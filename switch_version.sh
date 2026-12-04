#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ACTIVE_FILE="$ROOT/versions/active"

usage() {
  printf 'Usage: %s {dragon|terminal|status}\n' "$(basename "$0")"
}

version="${1:-status}"

case "$version" in
  dragon|terminal)
    mkdir -p "$ROOT/versions"
    printf '%s' "$version" > "$ACTIVE_FILE"
    printf 'Switched screensaver to %s.\n' "$version"
    printf 'Active file: %s\n' "$ACTIVE_FILE"
    printf 'Reload the screensaver window if it is already open.\n'
    ;;
  status)
    if [[ -f "$ACTIVE_FILE" ]]; then
      printf 'Current screensaver version: %s\n' "$(cat "$ACTIVE_FILE")"
    else
      printf 'Current screensaver version: dragon (default)\n'
    fi
    ;;
  *)
    usage
    exit 2
    ;;
esac
