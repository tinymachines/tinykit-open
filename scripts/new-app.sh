#!/usr/bin/env bash
# Start a new app on the kit: the starter (starter/: a front page, the kit's own pages, a short check, its words in
# English, Spanish and Japanese) on the example's build files, with the name filled in, the kit pinned to the newest
# tag, a git repo, and the dependencies installed. Then edit src/app.config.ts (who the app is) and src/App.tsx (its
# pages). This was a copy of the whole example: every zoo page and a 4,000-line check to cut away.
# scripts/check-starter.sh makes one and runs its check; the kit's check does that.
#   ./scripts/new-app.sh <name> [directory] [site] [port]
#   ./scripts/new-app.sh tinyweather ./tinyweather https://tinyweather.example 4550
# The port is the dev server's (bun run dev). Left out, it is the first of 4420, 4430 ... 4990 that no project beside
# the new one already names as its dev port: five apps once shared the example's 4410.
# Refuses when the directory exists. The name is the app's as it is written (lowercase is the convention; it is also
# the storage prefix and the PWA id). bun only, from the kit's public repo: no registry, no npm.
# KIT_FROM_CHECKOUT=1 (scripts/check-starter.sh) takes the kit from this checkout instead of the tag, as the example does.
# KIT_FROM_TARBALL=<file.tgz> (scripts/check-installed.sh) installs the kit from that file: real files in node_modules, as
# from git, and everything else here as for a real app.
set -euo pipefail
NAME=${1:?usage: new-app.sh <name> [directory] [site] [port]}
DIR=${2:-$PWD/$NAME}
SITE=${3:-https://$NAME.example.invalid}
KIT=$(cd "$(dirname "$0")/.." && pwd)
# the newest tag; a copy of the kit with no git history (docs/first-run.md) says its version in package.json
TAG=$(git -C "$KIT" describe --tags --abbrev=0 2>/dev/null) || TAG=v$(sed -nE 's/^  "version": "([0-9.]+)",?$/\1/p' "$KIT/package.json")
# the dev ports other projects name: `vite --port N` in a package.json, or server.port in a vite.config.ts
taken_ports() {
  local d
  for d in "$(dirname "$DIR")"/*/; do
    [[ -f "$d/package.json" ]] && grep -oE 'vite[^"]*--port[ =][0-9]+' "$d/package.json" | grep -oE '[0-9]+$' || true
    [[ -f "$d/vite.config.ts" ]] && grep -oE '\bport: *[0-9]{4,5}' "$d/vite.config.ts" | grep -oE '[0-9]+$' || true
  done 2>/dev/null | sort -un
}
PORT=${4:-}
if [[ -z "$PORT" ]]; then
  TAKEN=" $(taken_ports | tr '\n' ' ' || true)"
  for p in $(seq 4420 10 4990); do [[ "$TAKEN" == *" $p "* ]] || { PORT=$p; break; }; done
  [[ -n "$PORT" ]] || { echo "refusing: no free dev port from 4420 to 4990; name one as the fourth argument"; exit 1; }
fi
[[ "$PORT" =~ ^[0-9]{4,5}$ ]] && ((PORT > 1024 && PORT < 65536)) || { echo "refusing: the port is a number from 1025 to 65535 ($PORT)"; exit 1; }
[[ "$NAME" =~ ^[a-z][a-z0-9-]{1,30}$ ]] || { echo "refusing: the name is letters, digits and dashes, lowercase ($NAME)"; exit 1; }
[[ -e "$DIR" ]] && { echo "refusing: $DIR exists"; exit 1; }
command -v bun >/dev/null || { echo "refusing: bun is not on PATH"; exit 1; }
mkdir -p "$DIR"
# the example's build files and icons, without what an install makes; then the starter's pages, words and check over
# the example's, and the example's own extras away (its pad pictures, the scripts that draw its docs)
(cd "$KIT/example" && tar --exclude=node_modules --exclude=dist --exclude=dev-dist --exclude=out --exclude=bun.lock -cf - .) | tar -xf - -C "$DIR"
cd "$DIR"
rm -rf src/copy src/cel-types.ts public/pad-*.png public/pad.manifest.json
# the example's glossary (docs/glossary.md) is the example's own words, with links to its own pages: a new app writes
# its own src/glossary.yaml when it wants the helper. The starter's src/app.ts (below) is the plain one, with no
# glossary and no corner of its own.
rm -f src/glossary.yaml public/glossary.json
# the example's app-language proof (docs/app-language.md) is the example's own: its three page files, what kit gen
# wrote from them, their hand-written twins and their made-up data. A new app starts with one page file of its own, the
# front page (starter/src/pages/home.page.yaml), wired as the reference says; its src/gen is written below, once the kit
# is installed.
rm -rf src/pages src/gen src/proof src/data
cp -R "$KIT/starter/." .
# this app, not the example: the name, the site, the kit from GitHub at the newest tag (not file:..)
KIT_DIR="$KIT" python3 - "$NAME" "$SITE" "$TAG" "$PORT" <<'PY'
import json, pathlib, re, sys
name, site, tag, port = sys.argv[1:5]
pkg = pathlib.Path("package.json"); j = json.loads(pkg.read_text())
j["name"] = name
assert "--port 4410" in j["scripts"]["dev"], "the example's dev script no longer says --port 4410"
j["scripts"]["dev"] = j["scripts"]["dev"].replace("--port 4410", f"--port {port}")
import os
local = os.environ.get("KIT_FROM_CHECKOUT") == "1"
j["dependencies"]["@tinymachines/kit"] = f"file:{os.environ['KIT_DIR']}" if local else f"file:{os.environ['KIT_FROM_TARBALL']}" if os.environ.get("KIT_FROM_TARBALL") else f"git+https://github.com/tinymachines/tinykit-open.git#{tag}"
for d in ("maplibre-gl", "marked"):   # the example's zoo shows the map and Markdown specimens; an app adds the map when it uses it, and has marked from the kit (its own dependency since v0.3.283)
    j["dependencies"].pop(d, None)
j["scripts"]["check"] = "kit check"
pkg.write_text(json.dumps(j, indent=2) + "\n")
# the zoo's own styles go with the zoo: the example loads them, the starter has no zoo to style
g = pathlib.Path("src/styles/globals.css"); g.write_text("".join(l for l in g.read_text().splitlines(True) if "styles/zoo.css" not in l))
for f in ["src/app.config.ts", "src/pages/home.page.yaml", "index.html", "app.yaml"]:
    p = pathlib.Path(f); s = p.read_text()
    s = s.replace("https://example.invalid", "@@SITE@@").replace("https://example.com", "@@SITE@@")
    s = re.sub(r'\bexample\b', name, s)   # the word, as a name; the site goes in afterwards so its own words are untouched
    s = s.replace("@@SITE@@", site)
    p.write_text(s)
for f in ["src/copy/es.json", "src/copy/ja.json"]:   # the starter's words name the app as the config does
    p = pathlib.Path(f); p.write_text(re.sub(r'\bexample\b', name, p.read_text()))
sw = pathlib.Path("src/sw.ts"); sw.write_text(sw.read_text().replace('prefix: "ex"', f'prefix: "{name}"'))
cfg = pathlib.Path("src/app.config.ts"); cfg.write_text(cfg.read_text().replace('prefix: "ex"', f'prefix: "{name}"').replace("a kit app, for the kit's own checks", "what this app does, in one line"))
man = pathlib.Path("app.yaml"); man.write_text(man.read_text().replace("A kit app, for the kit's own checks.", "What this app does, in one line.").replace("show: false", "show: true"))
# the example's words to a search engine are its own: a new app says its own when it has them
cfg.write_text(re.sub(r"\n  // v0\.3\.254: what the app says of itself[^\n]*\n  website: \{[^\n]*\},", "", cfg.read_text()))
assert "website:" not in cfg.read_text(), "new-app.sh: src/app.config.ts still says website"
idx = pathlib.Path("index.html"); idx.write_text(idx.read_text().replace("ex:theme-css", f"{name}:theme-css").replace("A kit app, for the kit's own checks.", "What this app does, in one line."))
# the example's build can put its hand-written proof pages in the generated ones' place (KIT_PROOF=hand); a new app has neither
v = pathlib.Path("vite.config.ts")
v.write_text(re.sub(r"\n  // KIT_PROOF=hand[^\n]*\n  resolve: \{ preserveSymlinks: true, alias: [^\n]*\},", "\n  resolve: { preserveSymlinks: true },", v.read_text()))
assert "KIT_PROOF" not in v.read_text() and "\n  resolve: { preserveSymlinks: true }," in v.read_text(), "new-app.sh: vite.config.ts still carries the example's proof switch"
if not local:   # the kit from git is real files; from a checkout it is a link, as the example's is
    v = pathlib.Path("vite.config.ts"); v.write_text(v.read_text().replace("\n  resolve: { preserveSymlinks: true },", ""))
    t = pathlib.Path("tsconfig.json"); t.write_text(t.read_text().replace('\n    "preserveSymlinks": true,', ""))
PY
printf 'node_modules\ndist\ndev-dist\nout\n*.tsbuildinfo\n.DS_Store\n' > .gitignore
# The example's robots.txt says Disallow: / (the example is never deployed). A real app starts open: three apps went
# live with the example's copy, which blocked every crawler and agent while their pages said index: true. Close it on
# purpose, page by page, with index: false in app.config.ts.
HOST=${SITE#https://}; HOST=${HOST%%/*}
printf '# %s: open to search engines and agents (the kit'"'"'s standard robots.txt, scripts/new-app.sh in the kit).\n# A page kept out of search results says index: false in src/app.config.ts; the kit writes its noindex.\nUser-agent: *\nAllow: /\nDisallow: /api/\n' "$HOST" > public/robots.txt
bun install
# bun links no bin for a file: dependency: give the app the kit's `kit` as one from git has it
[[ "${KIT_FROM_CHECKOUT:-}" == 1 || -n "${KIT_FROM_TARBALL:-}" ]] && ln -sf ../@tinymachines/kit/bin/kit.ts node_modules/.bin/kit
# the page files compiled (src/gen), then the first commit, with bun.lock and src/gen in it: the tree is clean, so the
# app's own check and its deploy can name a commit
node_modules/.bin/kit gen
git init -q && git add -A && git -c user.name="$(git -C "$KIT" config user.name || echo kit)" -c user.email="$(git -C "$KIT" config user.email || echo kit@localhost)" commit -q -m "A new app on @tinymachines/kit $TAG, from the kit's starter"
echo
echo "made $DIR: $NAME on @tinymachines/kit $TAG, dev port $PORT"
echo "next:"
echo "  1. edit app.yaml (what it is) and src/app.config.ts: the tagline, the pages table, the doors, the shortcuts (the comment on each field says what it is)"
echo "  2. the front page is src/pages/home.page.yaml, plain data: edit it, add pages beside it, then bun run gen (the kit's docs/app-language-primer.md)"
echo "  3. public/logo.svg and the icons: yours (square, drawn in the brand colour); a dark-theme mark goes in logoDark"
echo "  4. cd $DIR && bun run dev        # http://localhost:$PORT"
echo "  5. bun run check                  # kit check: typecheck, lint, build, scripts/check-site.ts in Chrome; add a step for what the app does"
echo "  6. online: bun run build writes dist/, for any static host that answers an address with no file with /index.html (the kit's docs/first-run.md)"
