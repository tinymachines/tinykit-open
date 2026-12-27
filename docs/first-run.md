# First run: an app on the kit, on your own computer

For a person or an agent who has bun and a browser and has never seen the kit. By the end you have an app that installs on a
phone, works offline and passes its check, as a folder of files any static host can serve. It has no sign-in and needs
no server of its own.

Everything here runs in a terminal. Run each command from the folder the step before left you in.

## What you need

| | Why | Try |
|---|---|---|
| Linux. A Mac should work and has not been tried; Windows needs WSL | the scripts are bash | `bash --version` |
| [bun](https://bun.sh) 1.3 or later | installs, builds and runs the check. Not npm, yarn or pnpm | `bun --version` |
| git, with a name and an email set | the app is a git repo, and the check names the commit it passed | `git config user.name` |
| python3 | the script that makes the app uses it; nothing to install with it | `python3 --version` |
| Google Chrome or Chromium | the check opens the app in it | see below |
| The npm registry, reachable | React, Vite and the rest come from it | |

The check looks for `/usr/bin/google-chrome`. For a browser anywhere else, say where once, for every step:

```bash
export CHROME=/usr/bin/chromium
export CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"   # a Mac
```

If `git config user.name` prints nothing, set both now (`git config --global user.name "..."`, and `user.email`).

If this computer reaches the internet through a proxy (`HTTPS_PROXY` is set), also run
`export NO_PROXY="$NO_PROXY,localhost,127.0.0.1"`: the check talks to servers of its own on this computer.

## 1. Get the kit

```bash
git clone https://github.com/tinymachines/tinykit-open.git kit
tar -czf kit.tgz --exclude=node_modules --exclude=.git kit
```

The app installs the kit from that file, by its full path, so keep `kit.tgz` where it is.

## 2. Make the app

```bash
KIT_FROM_TARBALL="$PWD/kit.tgz" kit/scripts/new-app.sh myapp "$PWD/myapp"
cd myapp
```

The name is lowercase letters, digits and dashes, and the folder must not exist yet. When you know the address the app
will have, give it third: `... myapp "$PWD/myapp" https://myapp.example.org`. Without one the app is made for an address
that is not real, and you set it later (step 7).

You now have a git repo with one commit. It already runs:

```bash
bun run dev        # prints its address, http://localhost:4420 or near it; Ctrl-C stops it
```

## 3. Run the check once, before you change anything

```bash
bun run check
```

It takes a minute or two. It typechecks, lints, builds, then opens every page of the build in the browser: the header,
the Menu, themes, sharing, the app offline, buttons big enough to press, nothing loaded from a host but
its own. The last line is `ALL OK` and the commit it passed. Anything wrong is a line that starts `FAIL` and says what.

If this first run fails, the computer is missing something from the table above; the app is not at fault yet.

## 4. Change the front page

The front page is `src/pages/home.page.yaml`: plain data, no code. Edit it, then:

```bash
bun run gen        # compiles the page files into src/gen/. Never edit src/gen/ itself
```

The starter's page shows rows from `src/data/start.ts`. Once your page no longer names them, delete that file.

A mistake is printed as `file:line: what is wrong`, with what is allowed there.

Before you write a page, read `node_modules/@tinymachines/kit/docs/app-language-primer.md`: the whole page language on a
few pages. `docs/app-language.md` beside it is the full reference.

## 5. Add a page

One file for its data, one for the page.

`src/data/planets.ts`:

```ts
export const PLANETS = [
  { name: "Mercury", moons: 0, day: 1408 },
  { name: "Earth", moons: 1, day: 24 },
  { name: "Mars", moons: 2, day: 25 },
];
```

`src/pages/planets.page.yaml`:

```yaml
page:
  path: /planets
  title: Planets
  description: How many moons each planet has, and how long its day is.
  kicker: planets
  door: here                 # its place in the Menu: behind the door "here" of src/app.config.ts
  hint: Moons and days.

data:
  planets: { static: planets, export: PLANETS }

layout:
  - widget: Table
    caption: The planets
    rows: $data.planets
    key: name
    cols:
      - { head: Planet, field: name }
      - { head: Moons, field: moons, num: true }
      - { head: Hours in a day, field: day, num: true }
```

Then `bun run gen`. The page has its address, its entry in the page table and its place in the Menu, with no other edit.

To choose what to show something with, ask the kit instead of guessing. Name the shape of the data:

```bash
bunx kit pick --list                      # the shapes: rows, series, counts-by-kind, headline-numbers ...
bunx kit pick rows --count 8              # the widgets that fit, the best first
```

A page the language cannot say is written by hand: a `.tsx` in `src/pages/`, a line in `src/App.tsx`, and an entry in
`pages` and `doors` of `src/app.config.ts`.

## 6. Say who the app is, then check and commit

- `src/app.config.ts`: the tagline, the pages, the Menu's doors, the shortcuts. Each field has a comment in the kit's
  `src/app.ts`.
- `app.yaml`: the same name and site, and one line of what the app is. The check holds the two together.
- `index.html`: the title and description between the `tc:head` marks.
- `public/`: `logo.svg` and the icons are placeholders. Yours keep the same names and sizes.
- `src/copy/es.json` and `ja.json`: the app speaks Spanish and Japanese too. `bunx kit copy` says how much is translated and
  `bunx kit copy --missing es` lists what is not; a word with no translation shows in English. The check does not fail on
  these, so the starter's own tagline and description stay there until you change them. To drop a language, take it out of
  `copy:` in `src/app.config.ts`, with its file and, in the page files, its `lang:`.
- `scripts/check-site.ts`: the app's own part of the check. When you change the front page, change the line that says
  what Home shows (it starts `Home carries`), and add a line for each thing your app does.

```bash
git add -A && git commit -m "The planets page"
bun run check
```

Commit first: the check records the commit it passed. Fix what a `FAIL` names in the app. Never loosen the check to get
past one, and never edit the kit in `node_modules`: the next install puts it back.

## 7. Build it and put it online

Set the real address first, in four places: `site` in `src/app.config.ts` and in `app.yaml`, `og:url` in `index.html`,
and the first line of `public/robots.txt`. Then:

```bash
bun run build      # writes dist/. Run it after a check too: the check leaves its own stand-ins in dist/
```

`dist/` is the whole app. Any host of static files can serve it, given two things:

- **https.** Installing, working offline and the phone's sensors need it. `localhost` counts.
- **An address with no file gets `/index.html`, with status 200.** The app draws `/planets` itself; there is no
  `planets.html`. Hosts call this a single-page app, a rewrite or a fallback.

To see the build as a host would serve it: `bunx kit serve dist --port 4600` (it does the fallback).

## What the app asks of other servers

Nothing. Every service the kit can use is named in `src/services.js`, and all of them are off: Share gives the page's own
address, the footer carries no mark, and no page asks a host but the app's own. The check fails a page that does.

To have a picture beside a shared link, name a PNG of your own as `og:image` in `index.html`. An app that has a service of
its own names it in `src/app.config.ts` (`services: { cdn: "https://..." }`) and its host under `origins:` in `app.yaml`.
