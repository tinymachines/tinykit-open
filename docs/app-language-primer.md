# TinyKit script primer (the app language)

For agents building or converting TinyKit pages: read this first. `test/primer.test.ts` holds its widget table,
formatters, limits and examples to the kit, and a change to the language or the registry updates this file in the same
commit. The full reference is `docs/app-language.md`
(about 1,600 lines); check details there.

## The idea in five lines

- A page is **one YAML file of plain data**: `src/pages/<name>.page.yaml`.
- `kit gen` compiles every page file into `src/gen/` (the components, route table, page list, Menu doors and words). **Never edit `src/gen/`.**
- `kit check` fails if `src/gen` doesn't match the page files exactly. `kit gen --check` runs that comparison alone.
- The vocabulary is **closed**: registry widgets only, eight primitives, a fixed set of expressions and formatters. No code, imports, HTML or escape hatch.
- Anything a page file can't express stays a hand-written `.tsx` page. Both kinds live in one app.

The starter (`starter/src/pages/home.page.yaml`) is the smallest whole example.

## Workflow

1. Write or edit `src/pages/<name>.page.yaml`. Name it in lower case with single hyphens, ending `.page.yaml`; `.page.yml` is refused.
2. Run `kit gen`. Faults print as `file:line: what is wrong`, with what is allowed there.
3. Run `kit check` before committing: it covers stale `src/gen`, the 44 px rule, focus, words, data reads and samples.
4. Wiring the app is a one-time job (see "Wiring an app, once" in the reference). After that, adding a page file adds its route, page entry and door with no other edit.

## A whole page

```yaml
page:
  path: /events
  title: Events
  description: What happened, where and when.
  kicker: events
  door: data                 # which Menu door it sits behind
  hint: Every event, newest first.
  # after: /map              # optional: the page it comes after in the Menu (or before:); else it comes last

data:
  events: { static: events, export: EVENTS }     # src/data/events.ts, export EVENTS

state:
  q: { type: text }                              # kept in the address as ?q=

layout:
  - widget: Filter
    label: Find a place
    value: $state.q
    on:
      change: { set: { q: $event } }
  - each: $data.events
    where: $item.place contains $state.q
    sort: -time
    key: id
    empty: No place has that in its name.
    do:
      - prose: "**{$item.place}**, magnitude {$item.mag|round:1}"
```

## The eight primitives

| Primitive | What it does |
|---|---|
| `page` | Path (`:id` is a parameter, read as `$param.id`), title, description, kicker, door and hint. Optional: `head` (title, description and tab from data), `lede`, `found` (otherwise the page shows Not here), `samples` (addresses `kit check` opens), `index` (may a search engine list it) and `card` (`plain`, `home` or `theme`). |
| `data` | Named sources. `static` (a module export in `src/data/`), `api` (a same-origin GET), `feed` (a websocket on the app's own host), and sources made from the others: `from` (one item picked, `all: true` for every match, or `columns:` to name the places of rows that are lists), `first` (the first of several that says something), `fields` (a record's fields as rows) and `series` (one Plot series per numeric field). |
| `state` | Named values: `text`, `number`, `flag`, `one-of` or `set`. Kept in the address unless `in: local`. A bad address value falls back to the default. |
| `widget` | A registry widget by name, with props. Containers take `children:`; word widgets take `text:`. |
| `layout` | `section`, `panel`, `stack`, `row`, `split`, `rail`, and `prose` (safe Markdown). |
| `each` | Repeats blocks over a list, with `where`, `sort` (`-` for high to low), `limit`, `key`, `empty` and `thin`. |
| `when` | Shows its blocks while an expression holds. |
| `set` | The only thing an event may do: give state a value. `{ toggle: $event }` adds an item to a set or removes it. |

**Bindings:** `$data.x`, `$state.x`, `$item.field`, `$param.x` and `$event`. Inside text, write `"{value|formatter}"`. `$$` is a literal `$`, and `{{` and `}}` are literal braces.

## Data sources you'll use most

```yaml
data:
  # live, from the app's own API
  kinds: { api: /api/v1/dex/kinds, label: the kinds }
  # one record picked from another source
  kind:  { from: $data.kinds, where: $item.kind == $param.kind }
  # a parameter in the path; asked only when the condition holds
  pins:  { api: "/api/v1/dex/{$param.kind}/pins", when: $data.kind.n_located >= 25 }
  # paged by the server, with page and order in the address
  roster:
    api: "/api/v1/dex/{$param.kind}"
    paged: { per: 25, page: $state.page, sort: $state.sort, as: offset }
    rows: /slots
    total: /total
  # read again every 60 s; the answer must hold these fields within 10 s
  status: { api: /api/v1/status, every: 60, within: 10, must: { has: [/total], rows: [/events] } }
  # a newest-first list that does not move under a reader: new rows wait behind "3 new: show them"
  activity: { api: /api/v1/activity, every: 45, hold: { key: id, rows: /lines } }
```

- **Same-origin GET only**: no host, method, headers or body. A value in the address is always one encoded part of it.
- **The kit draws the loading, slow, failed, 429 and empty states** in one line above the block. Don't build your own spinners or error text.
- **A `snapshot:` (a static export) is shown until the API answers.** It is also how you mock a page: point the source at placeholder data, then swap to `api:` later, with no layout change.
- **An answer is checked against how the page reads it.** A list read as rows must answer a list, and a record read by its fields must answer a map. Anything else is a failure the page states, never a blank page.
- `mesh:` is reserved and fails.
- **When the page read it**: `$read.knocks` is the moment the page last read its api source `knocks`, for an API whose
  answers carry no time: `{ widget: Fetched, at: $read.knocks }`, or `"Read {$read.knocks|ago}."`. Each answered read
  stamps it, a timer's re-read of the same answer too, so it stays true.
- **In the reader's language**: `lang:` on a source names the languages beside English:
  `{ static: games, export: GAMES, lang: { ja: GAMES_JA } }`, or `{ api: "/api/v1/{$lang}/notes", lang: [ja] }`. A reader of
  a language that is not there, or whose address answers 404, is given the English, and the page says so once at its
  top by itself. `$lang` is the language in use anywhere: `link: "https://example.org/{$lang}/games/{$item.id}"`.
- **Pull to refresh**: `refresh: true` on `page:` makes a pull at the top read the page's api sources again, as a hand
  page that hands its reads to `useRefresh` does. Left out, a pull loads the page again whole.

## Feeding a widget from API rows

API rows use the server's field names, and widgets use their own. Map them with `as:`:

```yaml
- widget: GeoMap
  label: Where the slots are
  fit: true
  many: { each: $data.roster.slots, as: { id: $item.slot_id, lon: $item.lon, lat: $item.lat, label: $item.name } }
```

## Expressions and formatters (closed lists)

- **Expressions:** paths (`$data`, `$state`, `$item`, `$param`, `$read.source`, when the page read it, and `$lang`, the language it is read in); numbers, `'words'`, `true`, `false`, `null` and `[lists]`; `== != < <= > >=`; `+ - * /`; `and or not` and brackets; `in` and `contains` (contains ignores case); `count() sum() max() min() days(a, b) first(a, b, ...)`. Nothing else, no other call. Arithmetic on a missing number gives nothing, not 0, and a comparison with nothing is false both ways.
- **Formatters:** `date[:short|long]`, `time`, `number[:n]`, `round[:n]`, `bytes`, `plural:one:many`, `cut:n`, `upper`, `map:a=x,b=y,*=z`, `band:4:6:7`, `json`, `auto`, `link[:words]`, `outside:host[:host...]` (up to 20 hosts), `ago`, `local[:date|time|both]`. Chain at most eight.
- **Times:** `date` and `time` are UTC. `ago` is how long ago, in the reader's language ("3 min ago"), and the page
  is drawn again every 15 s while it is shown, so it keeps up. `local` is the reader's own zone: "Dec 17, 3:04 PM";
  `local:date`, `local:time`, and `local:both`, which adds the UTC time ("Dec 17, 3:04 PM (20:04 UTC)"). A table's
  cell takes each as its `format:` (`{ head: Last, field: last, format: ago }`).
- **Cells that say more**: `none: unknown` on a column is the page's words where the value is empty (with any kind of
  cell). `text: "{$item.as_org} AS{$item.asn}"` (with a `key`, in place of `field`) is words with the row's values in
  them. `value: "$item.hits * 100 / $data.knocks.total"` (with a `key`) is worked out from the row, shown through
  `format`, and what `sort: true` sorts by; beside a `text:`, the text shows and the value sorts. A paged source's
  table cannot sort by what the page works out.
- **Rows into a scatter's series**: a source `{ series: $data.runs, by: mark, x: predicted, y: measured, label: name }` is
  one series for each value of `mark`, a point for each row, ready for a Plot's `series`.
- **A press in a table's row**: `press: { set: { open: $item.id } }` on a column makes the cell a button.
- **A table under a heading of the same words**: `caption:` with `captionHidden: true`, never the words drawn twice.
- **Links in a cell, and a row's address**: `parts: true` on a column says its field is a list of words and `{ text,
  href }`, with `between: " · "` between them and `outside: { hosts: [...] }` for links that leave.
  `id: <field>` on the Table gives each row an address: `/glossary#split` opens at it.

## The widget registry (what the language can place)

The registry is `src/registry/` (56 entries); a test keeps each entry in step with the widget's TypeScript props.

Look a widget up rather than choosing by taste: `kit pick <shape>` gives the widgets for a shape of content, best
first, each with its data contract, its footprint on a phone, its limits and when to pick it; `--count N` and
`--fields a,b,c` rank them for the data in hand, `kit pick --list` names the shapes, and `--json` is for an agent.
From an app's checkout run it as `bunx kit pick <shape>` (the app's own kit, or later); from the kit's own checkout,
`bun bin/kit.ts pick <shape>`. The table and the which-one lines below are written from the same index
(`src/registry/pick.ts` and `shapes.ts`).

<!-- kit pick: the widget table, written from src/registry/pick.ts by bun bin/pick.ts --write-primer; do not edit it here -->

| Need | Widget, best first |
|---|---|
| A list a reader taps into (`tap-list`) | `Items`, `Item`, `Table`, `Cards` |
| Records to sort, page or compare by their fields (`rows`) | `Table` |
| A long list shown a part at a time (`long-list`) | `Table`, `Paging` |
| A few headline numbers (`headline-numbers`) | `Stats`, `Stat`, `Sparkline` |
| A key-and-value sheet: one thing's facts (`key-values`) | `Facts`, `Table` |
| Two things side by side (`compare-two`) | `Facts`, `Table` |
| Things that happened, in time order (`events`) | `Timeline`, `Table`, `Items` |
| Readings over time or over steps (`series`) | `Plot`, `Lines`, `Sparkline` |
| Counts by category (`counts-by-kind`) | `HBars`, `Table` |
| A count each day, bin or step (`counts-per-step`) | `Bars`, `BinBars`, `StackBars` |
| Counts in a grid of cells (`grid`) | `HeatGrid` |
| A level, or how far along (`level`) | `Meter`, `Progress` |
| A choice of one (`choose-one`) | `Seg`, `PillsOne`, `Tiles` |
| A choice of several (`choose-many`) | `Pills`, `TilesMany` |
| A text filter over a list (`text-filter`) | `Filter` |
| A label beside a thing (`label`) | `Tag`, `StatusTag`, `KindBadge`, `Mag` |
| Whether something works (`health`) | `HealthTag`, `Tag` |
| Pictures to look at (`pictures`) | `Gallery`, `Cards` |
| Cards, each a picture leading to a page (`cards`) | `Cards`, `PictureCard` |
| Places on a map (`map`) | `GeoMap` |
| Things and what joins them (`graph`) | `Graph` |
| A model's architecture, drawn from its description (`model`) | `ModelDiagram` |
| Work done over time, in order and by kind (`work`) | `TimelineBar`, `Legend` |
| The steps of a job and which it is on (`job`) | `JobSteps` |
| How a project is doing (`project`) | `ProjectCard` |
| Entries to read, one open at a time (`notebook`) | `Notebook` |
| Long text (`long-text`) | `Markdown` |
| Words set as they are written (`code`) | `Code` |
| The steps of a how-to (`how-to`) | `HowTo` |
| A notice set apart (`notice`) | `Note`, `Band` |
| Nothing to show (`nothing`) | `Empty` |
| More about a thing, a tap away (`more-about`) | `Tray`, `PageWindow`, `Fold`, `Press` |
| A desk the reader arranges (`desk`) | `Panels`, `Panel` |
| A part of the page set apart (`section`) | `Band`, `Fold` |
| A front page's first words (`page-head`) | `Hero` |
| Where the numbers come from, and when they were read (`sources`) | `Provenance`, `SourceChip`, `Fetched` |

<!-- kit pick: end -->

**Which one, when two could do:**

<!-- kit pick: the which-one lines, written from src/registry/shapes.ts by bun bin/pick.ts --write-primer; do not edit them here -->

- **A list a reader taps into** (`kit pick tap-list`): `Items` of `Item`: a title, a line and a value a row, each row a press that opens a `Tray` or a link to its own page. A `Table` when the rows are compared by their fields. `Cards` when each row has a picture and a page of its own.
- **Records to sort, page or compare by their fields** (`kit pick rows`): `Table`: four cell kinds, paging by the page or the server, the order kept in the address; a card a row on a phone. Not for one thing's facts (that is `Facts`).
- **A long list shown a part at a time** (`kit pick long-list`): `Table` pages itself (`per:`), or the server does. `Paging` (Show more, All) is the line under an `each` with a `limit`.
- **A few headline numbers** (`kit pick headline-numbers`): `Stats` holding a `Stat` each: up to six, a name, the number, its unit (`k` and `v`, not label and value). A `Sparkline` beside a number when its run of readings matters.
- **A key-and-value sheet: one thing's facts** (`kit pick key-values`): `Facts`: a name and its value a line. Not a two-column `Table` (it turns into cards on a phone) and not `Stat` (one big number).
- **Two things side by side** (`kit pick compare-two`): `Facts` with `a` and `b`: a second value column. A `Table` when there are more than two things.
- **Things that happened, in time order** (`kit pick events`): `Timeline` to read down, newest first (it sorts by `when`). A `Table` to sort, page or compare them by their fields. `Items` when each event opens more.
- **Readings over time or over steps** (`kit pick series`): `Plot` takes rows (a series per field, against time or a value; names along the bottom with `x: { kind: linear, ticks }`). `Lines` when each series is a list over shared steps already: a page file cannot turn rows into series. `Sparkline` for one small run beside a number.
- **Counts by category** (`kit pick counts-by-kind`): `HBars`: a few named numbers, the longest first, up to about twelve. A `Table` past that, sorted by the count.
- **A count each day, bin or step** (`kit pick counts-per-step`): `Bars` for one count a day. `BinBars` for counts per bin, one or two series. `StackBars` when each step is stacked by kind; like `Lines` it takes lists already, and a page file cannot turn rows into series.
- **A level, or how far along** (`kit pick level`): `Meter` for a level against marked levels (a river, a battery). `Progress` for how far along, 0 to 100 percent.
- **A choice of one** (`kit pick choose-one`): `Seg` for one of a few short choices (four or fewer). `PillsOne` for more than four, or with counts (it scrolls sideways on a phone). `Tiles` for big choices with a hint each. The kit's Window (not in the registry) is Seg with the choice in the address, which page state already does.
- **A choice of several** (`kit pick choose-many`): `Pills` for several of many with counts and an All, to filter. `TilesMany` for big choices with a hint each.
- **A label beside a thing** (`kit pick label`): A word in a tone, `Tag`. Measured, model or wild, `StatusTag`. An event's kind with its glyph, `KindBadge`. A magnitude by its band, `Mag`.
- **Whether something works** (`kit pick health`): `HealthTag`: live, warn, fail or quiet, by glyph and word. A `Tag` only for a word the four do not say.
- **Pictures to look at** (`kit pick pictures`): `Gallery` when the pictures are the thing, opened whole on a tap. `Cards` of `PictureCard` when each picture leads to a page of its own.
- **Cards, each a picture leading to a page** (`kit pick cards`): `Cards` holding a `PictureCard` each: three across on a desk, one under another on a phone.
- **Places on a map** (`kit pick map`): `GeoMap`: a pin or a handful (`points`), tens of thousands as density (`many`), tracks (`lines`), outlines filled in a tone (`areas`). The kit's WorldMap and StreetMap are not in the registry; StreetMap is for streets.
- **Things and what joins them** (`kit pick graph`): `Graph`: on a phone it wants fewer than about 60 nodes.
- **Work done over time, in order and by kind** (`kit pick work`): `TimelineBar`: one bar, a part for each piece as wide as the time it took. `Legend` once above several, with the same `kinds`.
- **The steps of a job and which it is on** (`kit pick job`): `JobSteps`. `Progress` for a job with a number and no steps.
- **How a project is doing** (`kit pick project`): `ProjectCard`, with a `TimelineBar` in it where there is one. A bare `HealthTag` for the state alone.
- **Entries to read, one open at a time** (`kit pick notebook`): `Notebook` where each entry is Markdown the app's API sends when it is opened. `Items` where each is a page of its own.
- **Long text** (`kit pick long-text`): `prose` (a layout block) for words written in the page file. `Markdown` for words that come from data. A prose blockquote (`> words`) for a quotation.
- **Words set as they are written** (`kit pick code`): `Code`, with the `json` formatter for a value; `prose` for words around it.
- **The steps of a how-to** (`kit pick how-to`): `HowTo` for steps to read and follow, each a title, words and a picture. A prose numbered list for a few short steps with no titles or pictures. The kit's Steps (not in the registry) is a sheet that takes answers a step at a time.
- **A notice set apart** (`kit pick notice`): `Note` when its tone matters (info, warn, alert). `Band` is a feature's block in a story's own colours, not a warning.
- **Nothing to show** (`kit pick nothing`): `Empty` when the data has nothing (a quiet week), with a way on, under a `when` that counts the list. An each's `empty:` words when a filter narrowed the list to nothing. The kit's Waiting (not in the registry) when a read failed or is on its way; a page file gets that for its api sources by itself.
- **More about a thing, a tap away** (`kit pick more-about`): A `Tray` opened by an `Item`'s or a `Press`'s press, drawn under a `when` or an `each` and closed by its button, Escape or the dim: the reader stays on the page, and only a Tray suits a phone for a few facts. A `PageWindow` for a whole page in a window: in a `Fold` it waits for the tap; under a `when` a choice opens it and Leave closes it. A `Fold` for a part of this page that opens in place. The kit's PosterFrame (not in the registry) is for a heavy page, a game, that stays a poster until pressed.
- **A desk the reader arranges** (`kit pick desk`): `Panels` holding a `Panel` each, the order and sizes kept for the reader under `keep`, not as page state; only where the reader should arrange; a fixed layout is `split`, `row` or sections.
- **A part of the page set apart** (`kit pick section`): `Band` for a block in a story's own colours. `Fold` for a part the reader opens. A `section` or a `panel` (layout blocks) for a plain part.
- **A front page's first words** (`kit pick page-head`): `Hero` on a front page only: it takes half a phone's screen.
- **Where the numbers come from, and when they were read** (`kit pick sources`): `Provenance` for a page's sources, licence and snapshot. `SourceChip` beside one number. `Fetched` for when the data was read.

<!-- kit pick: end -->

Each widget's props, types and events are tabled in the reference under "The widgets and their props". Those tables are generated from the registry, so they stay current.

**Two drawings come through prose.** `prose` is the kit's Markdown, so a fenced block marked `flow` in it is drawn as a
flow diagram (`docs/flow-diagrams.md`), and one marked `feynman` as a Feynman diagram (`docs/feynman.md`):

```yaml
layout:
  - prose: |
      How a reading travels:

      ```flow
      Readings
      box mic 0 0 Microphone
      box count 1 0 Counter
      mic -> count : one second at a time
      ```
```

**Tap a panel, open more.** `PageWindow` is the piece for it:

```yaml
page:
  path: /rooms
  title: Rooms
  description: Every room, each a tap away.
state:
  room: { type: one-of, options: [none, kitchen, porch] }
layout:
  - widget: Fold
    label: Open the kitchen here
    children:
      - { widget: PageWindow, src: /rooms/kitchen, title: The kitchen }
  - widget: Seg
    label: Open a room
    options: [{ id: none, label: None }, { id: kitchen, label: Kitchen }, { id: porch, label: Porch }]
    value: $state.room
    on:
      change: { set: { room: $event } }
  - when: $state.room != 'none'
    do:
      - { widget: PageWindow, src: "/rooms/{$state.room}", title: "The {$state.room}", on: { leave: { set: { room: none } } } }
```

A map's or a graph's `pick` can set the state the same way (`room: $event.id`).

**Tap a row, read more in a drawer.** `Items`, `Item` and `Tray`. The row's press gives its id, an `each` finds that
row and draws its `Tray`, and the Tray's close clears the state:

```yaml
page:
  path: /rooms
  title: Rooms
  description: Every room, a tap from its facts.
data:
  rooms: { static: rooms, export: ROOMS }
state:
  open: { type: text }
layout:
  - widget: Items
    label: Rooms
    children:
      - each: $data.rooms
        do:
          - widget: Item
            id: $item.id
            title: $item.name
            meta: $item.reading
            on: { press: { set: { open: $event } } }
  - each: $data.rooms
    where: $item.id == $state.open
    do:
      - widget: Tray
        label: $item.name
        on: { close: { set: { open: "" } } }
        children:
          - { widget: Facts, label: What it reads, rows: $item.facts }
```

The open row is in the address (`?open=porch`), so a link or a reload opens on its drawer. A text state replaces the
address's entry, so a browser's Back leaves the page; a phone's back closes the drawer.

**A desk the reader arranges.** `Panels` and `Panel`. The order and sizes are kept for the reader as the app's
preference in this browser, under the name `keep` gives; the page's state says only whether they are arranging. Write
`keep` whole, give each Panel its own `id`, and write the panels out (no
`each`). Use Panels only where the reader should arrange; a fixed layout is `split`, `row` or sections.

```yaml
page:
  path: /desk
  title: My desk
  description: The panels you keep, in your order.
data:
  now: { static: desk, export: DESK }
state:
  mode: { type: one-of, options: [read, arrange], in: local }
layout:
  - widget: Seg
    label: The panels
    options: [{ id: read, label: Read }, { id: arrange, label: Arrange }]
    value: $state.mode
    on: { change: { set: { mode: $event } } }
  - widget: Panels
    keep: desk
    arrange: "{$state.mode == 'arrange'}"
    cols: 4
    children:
      - { widget: Panel, id: rain, title: Rain today, w: 2, children: [{ widget: Sparkline, label: Rain, values: $data.now.rain }] }
      - { widget: Panel, id: river, title: The river, children: [{ widget: Meter, label: River level, value: $data.now.level }] }
      - { widget: Panel, id: notes, title: Notes, children: [{ prose: Three gauges read every hour. }] }
```

**Gap:** most of the kit's components are not in the registry, so a page file can't place them. Left out, each for a
reason: `ReadPanel` (a plate placed over a live view), `Steps` (a function decides whether
each step may go on), and the presses that send or call something: `PressButton`, `WorkButton`, `ActionGroup` and
`Confirm` (a page file does not write). Others not in the registry: the lab audio widgets (`Spectrum`,
`Spectrogram`, `Transcript`), the sensor lab's `FeatureMeter`, `TeachButton` and `RuleReadout`, the patch bay's
`PatchBay` and `StepGrid`, and the diagram pen (`widgets/shapes.js`, `docs/diagram-shapes.md`) with the hardware
diagram drawn from code. A page that needs one of these stays a hand-written `.tsx` for now. Don't work around this; say which widget you needed.

## Rules agents trip on

- Never edit `src/gen/`. Run `kit gen` after every page file change.
- Use one path per page. A page file can't take a path the app's own pages already have, and `/zoo/:id` would shadow `/zoo/widgets`. Give it a fixed part, as in `/zoo/item/:id`.
- A page with a parameter in its path can't sit behind a door. Give it `samples:` so `kit check` opens it.
- Links from data are links only to this site, or to hosts listed under `outside:`. A value never supplies a host or scheme; that is refused when the page file is read.
- A word widget's `text:` with a value in it takes braces: `text: "{$item.tag}"`. So does the title of a
  `panel` or a `section` (`title: "{$item.name}"`): a bare `$item.tag` there is refused. A widget's prop takes a bare
  binding (`title: $item.name` on an `Item`).
- Words are English and get keys in `src/gen/words.json`. Translations go in `es.json` and `ja.json`. A `Facts` value
  that is words is one too: `v: side by side`.
- Prose: `## Tiles {#tiles}` gives a heading its address; write one wherever another language links to it, and keep it
  in the translation as `{{#tiles}}`. `<br>` breaks a line inside a table's cell, and is text anywhere else. Lists
  show their numbers and dots, headings their size, and a link alone in its paragraph or item is 44 px tall: add no
  styles for these.
- `?hl=ja` in an address stays for the visit: a link needs no `hl` of its own to keep the language.
- A link to an address in the config's `outside` (a file, a page the server answers) opens it, from an
  `Item`, a `Facts` row or prose, as from the Menu.
- **Converting a hand page: carry its translations.** The page file's words get new keys (`pg.<page>.<hash>`), so
  the Spanish and Japanese the app had for the hand page are not used by themselves. After `kit gen`, run
  `kit copy --carry` (it lists what it would carry) and `kit copy --carry --write`: each page-file word whose English
  is the same as an app key's takes that key's translation, with a value's place renumbered ("Ver {what}" becomes
  "Ver {0}"). Words the hand page built from parts are new sentences: translate those yourself, then `kit copy`
  shows what is left. Delete the hand page's keys only once nothing uses them.
- Limits: a page file is at most 512 kB and nests at most 40 levels; its name is at most 40 characters; an expression is at most 2,000 characters, 24 levels deep and 24 operations of arithmetic.
- If you can't express something, don't invent syntax. Write the page by hand and note what was missing, so the language can grow.

## Out of v0

`mesh` data, a feed the page writes to, a feed on another host, writes, async presses, modals, table
cells beyond the kinds above, the admin frame, a `mount(el, ctx)` module, boot-line injection, and a grammar of its own.

## Where to look

- Reference: `docs/app-language.md`.
- Registry: `src/registry/index.ts`, `types.ts`
- Tests that double as examples: `test/pagelang-doc.test.ts` (every example in the reference compiles)
- A page file to start from: `starter/src/pages/home.page.yaml`
