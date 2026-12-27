# The words, in containers: moving an app's copy and translating it

Words live in files, one a language, and never in the code.

## The shape

- One JSON file per language: `src/copy/en.json`, `src/copy/es.json`, and so on. Keys are nested objects:
  `{ "home": { "title": "The time here" } }` is the key `home.title`.
- A value is a string, or a plural set: `{ "one": "{n} page", "other": "{n} pages" }`. The forms are the language's
  own (`Intl.PluralRules`): Polish has `few` and `many`, Arabic has six. English needs `one` and `other`.
- `{name}` in a value is a slot, filled by `t(key, { name })`. Every translation keeps English's slots: `kit check`
  fails a container whose slots differ, since a dropped `{n}` breaks the page.
- English is the source and the fallback, key by key. A language with half its keys ships, and the rest show in English.

## Moving an app's words (English only, no translation yet)

1. Make `src/copy/en.json` and give it to the app: `import en from "./copy/en.json"` in `src/app.config.ts`, and
   `copy: { en }` in the config.
2. In a component: `const t = useCopy();` (from `@tinymachines/kit/lib/copy`), then `t("home.title")` where the
   words were. Outside a component (a helper), `t` itself, imported from the same module.
3. Name keys by where the words live (`home.lede`, `runs.empty`), not by what they say: the English may change.
4. One page at a time is fine. A page not moved yet keeps its English in the source and works as before.
5. `kit copy` says how many keys English has.

Leave out what is not interface copy: data (a run's name, a theorem), the app's name (it is the manifest's), code and
addresses.

## The config's words

The app's config (`src/app.config.ts`) keeps its English: the build reads it for the manifest, the sitemap and the
card. Each of its lines has a key that a translation container may hold, so it is translated without moving it:
`app.pages.<path>.title`, `.description` and `.kicker`; `app.doors.<door>.title` and `.hint`;
`app.doors.<door>.pages.<href>.title` and `.hint`; `app.doors.<door>.groups.<group>`; `app.tagline`; `app.notHere`;
`kit copy` counts them as English source and lists them with `--missing`. The Menu's
doors, the page's head and Not here show them in the reader's language.

## Translating

1. `kit copy --missing es` lists the keys Spanish lacks, each with its English (tab-separated), to hand to a translator
   or a model pass that a person reviews.
2. Write the answers into `src/copy/es.json` under the same keys, and give it to the app: `copy: { en, es }`.
3. `kit check` fails a container that will not parse or whose slots differ, and notes keys English no longer has.
4. `kit copy` shows each language's share of English, so the drip shows its progress.

A language is offered only where the app has a container for it. The Menu shows "The language is ..." once there are
two or more. The reader's choice is kept in this browser. Left unset, the reader gets the first of their browser's
languages that the app has (`pt-BR` falls to `pt`), else English. An address may ask for one, `?hl=ja`: it holds for
that tab until it is closed or the reader picks another in the Menu, and never changes the choice they keep. `<html
lang>` and `dir` follow, so a right-to-left language turns the page.

## The kit's own words

The frame's words (the header's buttons, the app pad, the Menu) are `kit.*` in the kit's own `src/copy/<lang>.json`,
English, Spanish and Japanese. An app offering a language the kit has no frame words for gets the frame in English
until they are added to the kit.

## Japanese

- **Plurals:** Japanese has one form, so a plural set is `{ "other": "{n} ページ" }`, keeping every slot English's forms
  use.
- **Register and names:** polite (です/ます) in sentences; short labels are noun phrases (保存, 閉じる). App names, the names
  of their parts, product and tech names stay in Latin script.
- **Type:** `--sans`, `--disp` and `--serif` end with the Japanese fonts every phone and desktop has (Hiragino, Yu,
  Noto CJK), before the generic family, so nothing is downloaded and Latin keeps its own faces.
- **Lines:** under `:lang(ja)`, `line-break: strict`, phrases kept whole where Chrome has `word-break: auto-phrase`, and
  no italics (stress is weight).
- **The words:** machine-made with the kit's terms pinned, every container's slots checked. A native read is worth
  getting before a launch aimed at Japan.
- The check picks Japanese in the example's Menu and reads the frame, a shared page, Not here, the fonts and the line
  rules.
