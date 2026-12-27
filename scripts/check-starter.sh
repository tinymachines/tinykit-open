#!/usr/bin/env bash
# The starter, checked: make a new app with scripts/new-app.sh on the kit as it is in this checkout, and run that
# app's own check (typecheck, lint, build, its check-site.ts in Chrome). What a new
# app starts from is then known to pass, each time the kit is checked. The app is made in a temporary folder and
# removed afterwards; KEEP=1 leaves it and says where.
set -uo pipefail
KIT=$(cd "$(dirname "$0")/.." && pwd)
T=$(mktemp -d "${TMPDIR:-/tmp}/kit-starter-XXXXXX")
trap '[[ "${KEEP:-}" == 1 ]] && echo "kept: $T" || rm -rf "$T"' EXIT
one() {   # NAME
  local app=$1; shift
  printf '\n== the starter%s\n' "${1:+, made with $1}"
  KIT_FROM_CHECKOUT=1 "$KIT/scripts/new-app.sh" "$@" "$app" "$T/$app" "https://$app.example.invalid" > "$T/$app.log" 2>&1 || { tail -20 "$T/$app.log"; echo "FAIL new-app.sh did not make the app"; return 1; }
  cd "$T/$app" || return 1
  local left; left=$(grep -rnE "zoo|MeltPage|kitReadme|cel-types" src scripts 2>/dev/null | head -3)
  [[ -z "$left" ]] || { echo "$left"; echo "FAIL the starter still carries the example's own pages"; return 1; }
  [[ -z "$(git status --porcelain)" ]] || { git status --short; echo "FAIL a new app's tree is not clean"; return 1; }
  bun run check
}
bad=0
one starterapp || bad=1
exit $bad
