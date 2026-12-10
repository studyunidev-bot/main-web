#!/usr/bin/env bash
set -euo pipefail

revision=${1:?Usage: bash scripts/package-studyunith-vps.sh COMMIT_SHA OUTPUT_DIRECTORY}
output_dir=${2:?Output directory is required}
if [[ ! $revision =~ ^[0-9a-f]{40}$ || $(uname -s) != Linux || $(uname -m) != x86_64 ]]; then
  printf 'A full commit SHA and a Linux x86-64 build are required.\n' >&2
  exit 1
fi

repository=$(cd "$(dirname "$0")/.." && pwd)
mkdir -p "$output_dir"
output_dir=$(cd "$output_dir" && pwd)
cd "$repository"

standalone=.next/standalone
if [[ ! -f $standalone/server.js || ! -d .next/static ]]; then
  printf 'Run the standalone production build before packaging.\n' >&2
  exit 1
fi
if compgen -G "$standalone/.env*" > /dev/null; then
  printf 'Build with environment variables supplied by the runner so the release contains no env file.\n' >&2
  exit 1
fi

archive="studyunith-vps-$revision.tar.gz"
stage_dir=$(mktemp -d)
trap 'rm -rf -- "$stage_dir"' EXIT
cp -a "$standalone/." "$stage_dir/"
cp -a public "$stage_dir/"
cp -a .next/static "$stage_dir/.next/"
install -D -m 0644 scripts/webb-exam-sweep-worker.mjs "$stage_dir/scripts/webb-exam-sweep-worker.mjs"
printf '%s\n' "$revision" > "$stage_dir/REVISION"

tar -C "$stage_dir" --exclude='./.local' --exclude='./.data' -czf "$output_dir/$archive" .
(
  cd "$output_dir"
  sha256sum "$archive" > "$archive.sha256"
)
