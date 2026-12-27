---
name: kit-app
description: "Make, extend or check an app on @tinymachines/kit (TinyKit), on any computer: the starter, a page as one YAML file, picking a widget, the check, and the static build any host can serve. Use for any new app or page on the kit."
---

# An app on the kit

`docs/first-run.md` in the kit is the same path step by step, with what to install first.

bun only (no npm, no yarn), nothing loaded from another host at runtime, no em dashes in shipped text, real data only
(never made-up rows on a page someone will read), stage explicit paths.

## 1. Make it

```bash
<the kit's folder>/scripts/new-app.sh <name> <directory> https://<its address>
```
The directory must not exist. It makes a lean app from the kit's `starter/`: a front page that is a page file, the kit's
own pages, a hundred-line check, its words in English, Spanish and Japanese, and one commit.
For a site inside an existing
repo, make it in a scratch directory and `rsync -a --exclude .git` it into place; the repo's own history takes it.

## 2. Say who it is, write its pages

- **Pages as data:** a page can be one YAML file, `src/pages/<name>.page.yaml`, compiled by `kit gen` (the app
  language). A new app's front page is one. Read the kit's `docs/app-language-primer.md` before writing or
  converting one; the whole reference is `docs/app-language.md`. What a page file cannot place stays a hand-written `.tsx`.
- **Pick each widget with `kit pick`, not by taste**: name the shape of what the part shows and run
  `kit pick <shape> --count N --fields a,b,c` (`kit pick --list` names the shapes and the field kinds), then use the
  first widget that fits, feeding it the fields its data line names. Take a lower one only for a reason the page can
  say; kit check notes a page file that uses a widget ranked below another for the same data. From the app's
  folder it is `bunx kit pick <shape>` (the app's own kit; kit itself is on no PATH).
- **Two languages**: `lang:` on a page file's source gives its data in the reader's language, `{#id}` on a heading in
  prose gives it one address in every language, and `?hl=ja` stays for the visit.
- **Cells, read times and pulls**: a column says `none: unknown` where its value is empty, `text:` for fields joined
  in words, `value:` for a number worked out in the page (sorted by it); `$read.source` is when the page read a source
  (`{ widget: Fetched, at: $read.knocks }`); `refresh: true` on `page:` makes a pull read again.
- **Converting a hand page:** after `kit gen`, `kit copy --carry --write` carries the app's translations to the page
  file's words where the English is the same; translate what is left (`kit copy`).


- `src/app.config.ts`: name, tagline, site, prefix, logo, pages (home first), doors, shortcuts. A brand's palette goes
  in `src/theme.ts` as `theme.extra` (seven colours a theme on the kit's fifteen tokens; `brand` is the one accent,
  `brandBg` the footer); check every pair against `lib/theme.ts checks()` before trusting it.
- `app.yaml` beside `src/` says the id, name, site and what the app is; `kit check` holds it to `src/app.config.ts`.
- Icons from the mark with `rsvg-convert` (48, 32, 192, 512; a full-bleed 180 for iOS; the maskable is the glyph at
  400 on a 512 plate). A wordmark that must follow the theme is an inline SVG component in `currentColor`.
- `index.html` title, description, theme-color and share picture; `vite.config.ts` manifest colours; `package.json` dev
  port.
- A page served as a file of its own (a game in `public/play/`): name it in `outside` (app.config.ts) and in the
  worker's `pass` (src/sw.ts), and link to the file itself (`/play/index.html`), which the worker keeps for offline;
  a bare `/play/` gets the app's shell.

## 3. Check it

```bash
bun run gen                         # after any change to a page file
git commit ...                      # first: the check names the commit it passed
bun run check                       # ends in ALL OK, or says each FAIL
```
- It opens the build in Chrome. `CHROME=/path/to/chrome` names the browser where it is not `/usr/bin/google-chrome`.
- `scripts/check-site.ts` is the app's own part: add a step for each thing the app does. Anything inside
  `page.evaluate` runs in the browser, so pass values in as arguments. A page that draws all the time (a WebGL game)
  never looks idle to Chrome: open it with `waitUntil: "load"`.
- Fix what a FAIL names in the app. Never loosen the check to pass it, and never edit `src/gen/` or the kit under
  `node_modules`.

## 4. Publish it

`bun run build` writes `dist/`, a folder of static files. A host serves it and answers an address it has no file for with
`/index.html`, over https (a service worker, install and the sensors need it). `docs/first-run.md` has the rest.

## Showing a workflow

Draw it as a plan, never as Mermaid: `lib/plan.ts` in the kit, `docs/plan.md`. On a page,
`<Plan plan={...} />` from `@tinymachines/kit/components/Plan`; as a file for a README or a reply,
`bunx kit plan <file.ts|json> --out plan.svg` (`--theme night`, `--width 900`), then
`rsvg-convert -w 1280 plan.svg -o plan.png` to look at it. Steps top to bottom, a gate with `back` for a check that
sends the work back, `parallel` for steps that run at once, `lanes` for where each happens.

## Rules that bit

- Never patch the kit inside an app: a fix that belongs to every app goes in the kit.
- `kit commit -m MSG -- PATH...` commits only the named paths, runs the app's own check on the commit and pushes on ALL
  OK only. A failed check leaves the commit local.
- A subagent's wait loop must not `pgrep -f` its own command line.
