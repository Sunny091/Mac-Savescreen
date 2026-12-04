#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
message=public/message.txt
if [[ ! -f "$message" || ! -x node_modules/.bin/esbuild ]]; then
  echo "Run npm ci and start SaveScreen once to create public/message.txt." >&2
  exit 1
fi
work="$(mktemp -d "${TMPDIR:-/tmp}/savescreen-export.XXXXXXXX")"
trap 'rm -rf "$work"' EXIT
bash macos/build-transition.sh "$work/scene"
swiftc -swift-version 6 -D LOCK_MOVIE_CLI -parse-as-library macos/UnlockTransition.swift macos/LockMovies.swift -o "$work/export"
out="${1:-$HOME/Movies/SaveScreen}"
mkdir -p "$out"
folder="$(mktemp -d "$out/Lock-$(date +%Y%m%d-%H%M%S)-XXXXXX")"
"$work/export" "$work/scene" "$message" "$folder"
