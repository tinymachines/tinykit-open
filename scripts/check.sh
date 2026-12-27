#!/usr/bin/env bash
# The kit's own check: types, lint, every unit test, an app that has the kit as real files, and the starter's whole check
# in Chrome (CHROME=/path/to/chrome). Ends in ALL OK or says what failed.
set -uo pipefail
cd "$(dirname "$0")/.."
[[ -d example/node_modules ]] || (cd example && bun install) || exit 1
[[ -e node_modules ]] || ln -s example/node_modules node_modules
bad=""
run() { printf '\n== %s\n' "$1"; local n=$1; shift; "$@" || bad+=" $n;"; }
run types bun --bun node_modules/.bin/tsc -p tsconfig.json
run "types without DOM" bun --bun node_modules/.bin/tsc -p tsconfig.node.json
run lint bun --bun node_modules/.bin/eslint . --max-warnings 0
run tests bun test ./test
run installed scripts/check-installed.sh
run starter scripts/check-starter.sh
[[ -z "$bad" ]] && echo "ALL OK" || { echo "FAILED:$bad"; exit 1; }
