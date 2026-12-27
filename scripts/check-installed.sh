#!/usr/bin/env bash
# A real app's build, on the kit as it is in this checkout. The example and the starter's check have the kit as a link
# to this checkout, so Node finds its files outside node_modules and loads their TypeScript. A real app has real files
# there, and Node refuses TypeScript under node_modules: anything the app's vite.config.ts reaches (its
# src/app.config.ts, and what kit gen writes for it) may take only types from the kit. v0.3.337's `after:` took a
# function, and every check passed while no app could build it. Here the kit's files are packed and installed, the
# starter is given page files that name their place, and it is compiled, typechecked and built. No browser:
# scripts/check-starter.sh has the app's own check.
#   ./scripts/check-installed.sh [<another checkout of the kit>]      KEEP=1 leaves the app and says where
set -uo pipefail
HERE=$(cd "$(dirname "$0")/.." && pwd)
KIT=$(cd "${1:-$HERE}" && pwd)
T=$(mktemp -d "${TMPDIR:-/tmp}/kit-installed-XXXXXX")
trap '[[ "${KEEP:-}" == 1 ]] && echo "kept: $T/installedapp" || rm -rf "$T"' EXIT
fail() { [[ -f "${2:-}" ]] && tail -25 "$2"; echo "FAIL $1"; exit 1; }
# what a git install carries: every file of the checkout that git has or would take, as it stands now
# (tar's 1 is a file whose links changed under it: another install of the same hard-linked files, the bytes the same)
( cd "$KIT" && git ls-files -z --cached --others --exclude-standard | while IFS= read -r -d '' f; do if [[ -f "$f" ]]; then printf '%s\0' "$f"; fi; done > "$T/files"
  tar --null -T "$T/files" --transform 's,^,package/,' -czf "$T/kit.tgz" 2> "$T/tar.log"; (($? < 2)) ) || fail "the kit could not be packed" "$T/tar.log"
KIT_FROM_TARBALL="$T/kit.tgz" "$HERE/scripts/new-app.sh" installedapp "$T/installedapp" https://installedapp.example.invalid 4471 > "$T/new-app.log" 2>&1 || fail "new-app.sh did not make the app" "$T/new-app.log"
cd "$T/installedapp" || exit 1
real=$(realpath node_modules/@tinymachines/kit/src/app.ts)
[[ "$real" == "$T/installedapp/node_modules/"* ]] || fail "the kit is not real files in the app's node_modules ($real), so this check would show nothing"
grep -qE 'preserveSymlinks"?: true' vite.config.ts tsconfig.json && fail "the app follows links as the example does, not as a real app"
# page files with a place after and a place before, and one that names none, beside the starter's own front page
page() { printf 'page:\n  path: /%s\n  title: %s\n  description: A page for the kit'"'"'s own check.\n  index: false\n  door: you\n%slayout:\n  - prose: One.\n' "$1" "$1" "${2:+  $2$'\n'}" > "src/pages/$1.page.yaml"; }
page second "after: /files"
page first "before: /files"
page last
node_modules/.bin/kit gen > "$T/gen.log" 2>&1 || fail "kit gen refused the page files" "$T/gen.log"
bun run typecheck > "$T/types.log" 2>&1 || fail "the app does not typecheck" "$T/types.log"
bun run build > "$T/build.log" 2>&1 || fail "the app does not build: does its vite.config.ts reach TypeScript in node_modules?" "$T/build.log"
[[ -s dist/index.html ]] || fail "the build wrote no dist/index.html" "$T/build.log"
got=$(bun -e 'import { APP } from "./src/app.config"; console.log(APP.doors!.find((d) => d.id === "you")!.pages.map((p) => p.href).join(" "))')
want="/first /files /second /theme /sensors /scan /share /app /last"
[[ "$got" == "$want" ]] || fail "the Menu's order is $got, not $want"
echo "OK   an app with the kit's real files in node_modules builds with after: and before: in its page files, and its Menu has them in place"
