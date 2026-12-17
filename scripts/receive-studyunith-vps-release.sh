#!/usr/bin/env bash
set -euo pipefail
umask 077
export PATH=/usr/bin:/bin

target=${1:-}
case "$target" in
  staging) port=3101 ;;
  production) port=3102 ;;
  *) printf 'Unknown deployment target.\n' >&2; exit 1 ;;
esac
if [[ ! ${SSH_ORIGINAL_COMMAND:-} =~ ^deploy\ ([0-9a-f]{40})\ ([0-9a-f]{64})$ ]]; then
  printf 'Only a release transfer is supported by this key.\n' >&2
  exit 1
fi
revision=${BASH_REMATCH[1]}
checksum=${BASH_REMATCH[2]}
base="/var/www/studyunith/managed/$target"
unit="studyunith-$target.service"
release="$base/releases/$revision"
exec 9>"$base/deploy.lock"
flock -w 10 9

allowed_migrations=$(cat "/etc/studyunith/$target/migrations.sha256")
[[ $allowed_migrations =~ ^[0-9a-f]{64}$ ]]
transition_file="/etc/studyunith/$target/migrations.transition"
transition_from=
if [[ -f $transition_file ]]; then
  transition=$(cat "$transition_file")
  if [[ $transition =~ ^([0-9a-f]{64})\ ([0-9a-f]{64})$ && ${BASH_REMATCH[2]} == "$allowed_migrations" ]]; then
    transition_from=${BASH_REMATCH[1]}
  fi
fi

read_pointer() {
  if [[ -L $1 ]]; then
    local pointer
    pointer=$(readlink -- "$1")
    [[ $pointer =~ ^releases/[0-9a-f]{40}$ && -f "$base/$pointer/server.js" ]] || return 1
    printf '%s' "$pointer"
  else
    [[ ! -e $1 ]]
  fi
}

switch_pointer() {
  ln -sfn -- "$2" "$incoming/link"
  mv -Tf -- "$incoming/link" "$base/$1"
}

check_status() {
  local status
  status=$(curl --silent --noproxy '*' --max-time 3 --output /dev/null --write-out '%{http_code}' \
    --header 'Host: www.studyunith.com' --header 'X-Forwarded-Proto: https' \
    "http://127.0.0.1:$port$1") || return 1
  [[ $status == 200 ]]
}

check_app() {
  local attempt
  for ((attempt = 0; attempt < 15; attempt++)); do
    if check_status /api/auth/csrf; then
      check_status / && check_status /gatpat/student/search && check_status /webb &&
        check_status '/api/webb/home-catalog?includeTutors=names'
      return $?
    fi
    sleep 1
  done
  return 1
}

old_current=$(read_pointer "$base/current")
old_previous=$(read_pointer "$base/previous")
if [[ -n $old_current ]]; then
  current_migrations=$(cat "$base/$old_current/MIGRATIONS_SHA256")
  [[ $current_migrations =~ ^[0-9a-f]{64}$ ]] &&
    [[ $current_migrations == "$allowed_migrations" || $current_migrations == "$transition_from" ]] || {
    printf 'The active release needs a separate, migration-aware update.\n' >&2
    exit 1
  }
fi
free_kib=$(df -Pk -- "$base" | awk 'NR == 2 {print $4}')
if [[ $free_kib -lt 1048576 ]]; then
  printf 'Reserve at least 1 GiB for the archive and the new release.\n' >&2
  exit 1
fi

incoming=$(mktemp -d "$base/.incoming.XXXXXXXX")
release_created=0
switch_started=0
cleanup() {
  local status=$?
  trap - EXIT HUP INT TERM
  if [[ $status != 0 && $switch_started == 1 ]]; then
    printf 'Activation failed. Restoring the prior state of %s.\n' "$unit" >&2
    local restored=1
    if [[ -n $old_current ]]; then
      if ! switch_pointer current "$old_current" || ! sudo -n /usr/bin/systemctl restart "$unit" || ! check_app; then
        restored=0
      fi
    elif ! sudo -n /usr/bin/systemctl stop "$unit" || ! rm -f -- "$base/current"; then
      restored=0
    fi
    if [[ $restored == 0 ]]; then
      printf 'Automatic rollback did not pass. Inspect %s before retrying.\n' "$unit" >&2
      release_created=0
    fi
  fi
  if [[ $status != 0 && $release_created == 1 ]]; then
    rm -rf -- "$release"
  fi
  rm -rf -- "$incoming"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

archive_limit=419430400
archive="$incoming/release.tar.gz"
head -c "$((archive_limit + 1))" > "$archive"
test "$(stat -c %s "$archive")" -le "$archive_limit"
printf '%s  %s\n' "$checksum" "$archive" | sha256sum --check --status
mkdir "$incoming/runtime"
tar --extract --gzip --file "$archive" --directory "$incoming/runtime" --no-same-owner --no-same-permissions
rm -- "$archive"
test -f "$incoming/runtime/server.js"
test "$(cat "$incoming/runtime/REVISION")" = "$revision"
if [[ $(cat "$incoming/runtime/MIGRATIONS_SHA256") != "$allowed_migrations" ]]; then
  printf 'Database migration set differs from the one approved for %s.\n' "$target" >&2
  exit 1
fi

if [[ $old_current == "releases/$revision" ]]; then
  check_app
  printf '%s already runs %s\n' "$target" "$revision"
  exit 0
fi
if [[ -e $release ]]; then
  test -d "$release" && test ! -L "$release"
  test "$(cat "$release/REVISION")" = "$revision"
  test "$(cat "$release/MIGRATIONS_SHA256")" = "$allowed_migrations"
else
  mv -T -- "$incoming/runtime" "$release"
  release_created=1
fi

switch_started=1
switch_pointer current "releases/$revision"
sudo -n /usr/bin/systemctl restart "$unit"
check_app
if [[ -n $old_current ]]; then
  switch_pointer previous "$old_current"
fi
switch_started=0
if [[ -n $old_previous && $old_previous != "$old_current" && $old_previous != "releases/$revision" ]]; then
  rm -rf -- "${base:?}/${old_previous:?}" || printf 'Could not remove the expired release %s.\n' "$old_previous" >&2
fi
printf '%s deployed %s\n' "$target" "$revision"
