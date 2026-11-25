#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TSX="$ROOT/node_modules/.bin/tsx"

if [ "$#" -gt 0 ]; then
  exec "$TSX" --conditions=react-server --test "$@"
fi

cd "$ROOT"
shopt -s nullglob
test_files=(tests/webb/*.test.ts tests/webb/*.test.mjs)
if [ "${#test_files[@]}" -eq 0 ]; then
  echo "No tests found in tests/webb"
  exit 0
fi
exec "$TSX" --conditions=react-server --test "${test_files[@]}"
