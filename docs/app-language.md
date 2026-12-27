# The app language, v0: a page as data

New to it? Read `docs/app-language-primer.md` first: the language on a few pages, for an agent building pages.

A page is one file of plain data, `src/pages/NAME.page.yaml`. `kit gen` compiles every page file into `src/gen/`.
The app's own code imports from there once, and after that a page is added, changed or removed by its page file
alone.

```
src/pages/events.page.yaml      the page, written by hand
src/gen/pages/Events.tsx        its component                          written by kit gen
src/gen/routes.tsx              the route table: path -> component     written by kit gen
src/gen/pages.ts                the PageInfo list                      written by kit gen
src/gen/doors.ts                the Menu's pages by door               written by kit gen
src/gen/words.json              every page's own words by key          written by kit gen
```

- A generated file starts by saying so and from what. It is never edited.
- `kit check` fails, naming the file, when `src/gen` is not exactly what `kit gen` writes: a page file changed
  without `kit gen`, a generated file edited by hand, one missing, or one with no page file behind it.
  `kit gen --check` is the same check alone.
- A page with no page file stays a hand-written `.tsx`. The two kinds live in one app.
- `marked`, the Markdown reader, comes with the kit (its own dependency). `kit gen` reads a page file's prose with it,
  to hold the links in it, and the page draws the prose with the same one.
- There is no escape hatch inside a page file in v0. What a page file cannot say is written as a hand-written
  page.
- An app with no page files and no `src/gen` has nothing written and nothing checked.

## Running kit gen

`kit gen` is a command you run; nothing runs it for you.

- **While you work:** run `kit gen` after you save a page file. The dev server sees the generated files change and
  reloads the page. A fault is printed as `file:line: what is wrong`, with what is allowed there.
- **Before a commit:** `kit check` runs the same comparison as `kit gen --check` and fails when you forgot.
- A page file's name is lower-case letters and digits with single hyphens between them (`slot-track.page.yaml`),
  and ends in `.page.yaml`. A file that ends in `.page.yml` is refused, not passed over.
- A page file is 512 kB at most and nests 40 levels at most.

## Wiring an app, once

```tsx
// src/App.tsx
import { matchRoute } from "@tinymachines/kit/lib/pagerun";
import { ROUTES } from "./gen/routes";
const gen = matchRoute(ROUTES, path);
if (gen) page = <gen.Page params={gen.params} />;
else if (path === "/") page = <Home />;          // the hand-written pages, as before
```

```ts
// src/app.config.ts
import { PAGES } from "./gen/pages";
import { withPages } from "./gen/doors";
pages: [ ...its own, ...PAGES ],
doors: withPages([ ...its own ]),
```

A page whose path has a parameter needs nothing more: its head comes from its entry in the page table, for any app
with a compiled page. the app wrapped its config in `src/app.ts`, and one that forgot showed "Not here" in the tab of
such a page. The wrapper still works and is no longer needed:

```ts
// src/app.ts, before kit v0.3.269 only
import { withPageHeads } from "@tinymachines/kit/lib/pagehead";
defineApp(withPageHeads(APP));
```

`kit gen` and `kit check` fail a page file whose path the app's own page table already has (its route would answer
first, and the app's own page would never show), and one whose door the app does not have.

They also fail a page file whose path, by its parameters, lies over pages of the app's own. A page file's route is
asked before the app's own pages, so `/zoo/:id` would answer `/zoo/widgets` and `/zoo/links`, and those pages would
never show. The message names the pages. Give the page file a fixed part of its own (`/zoo/item/:id`), or make those
pages page files too: a page file with no parameter is asked before one with. `kit gen` writes
`src/gen` and then says this and ends in failure, as it does for a path the table already has; the app's own pages
are the entries of its page table that no page file made, so a route written by hand with no entry cannot be seen.

## A whole page file

```yaml
page:
  path: /events
  title: Events
  description: What happened, where and when.
  kicker: events
  door: data
  hint: Every event, newest first.

data:
  events: { static: events, export: EVENTS }

state:
  q: { type: text }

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

### 1. page

```yaml
page:
  path: /events/:id          # a part that starts with ":" is a parameter, read as $param.id
  title: "Event {$param.id}" # a page with a parameter says its own title, with the value in it
  description: "What happened at {$param.id}."
  kicker: events             # optional
  index: true                # optional, true unless said
  card: plain                # optional: plain, home or theme
layout: []
```

It compiles to the route, the `PageInfo` entry and, with `door:` and `hint:`, the page's place behind one of the
app's Menu doors. The component opens with the kicker, the title as the `h1` and the description as the lede.

- A page whose path has a parameter cannot stand behind a door: the Menu has no value to give it.
- Its place behind the door is after the door's own pages, by its path, unless it says: `after: /tags` or
  `before: /tags`, the address of another page behind the same door. Pages that name the same one stand there in the
  order of their paths. An address the door has no page at is refused by `kit gen` and `kit check`. 
- Its title and description may carry a parameter of its path, `{$param.id}`, and nothing else. They are the page's
  head (the tab's title, what a search engine reads), said before any data is read. Nothing has to be wired for it
  (above).
- A page with no parameter writes its title and description as plain words.
- **`refresh: true`**: a pull at the top of the page reads its api sources again, and the page stays where it is, as a
  hand page that hands its reads' `reload` to the kit's `useRefresh` does. Left out, a pull loads the page again
  whole, as before. It is a page's to say, as it is a hand page's: the kit's own hooks hand nothing to
  `useRefresh` by themselves. What was read stays shown while the next read is out, and the source's line says it is
  reading. A page that reads no api source has nothing to read again, and is refused with a line.

**What a page says once its data is here**. The title and the description above are said before any data is read, and
they are what the page table holds. Four more keys are read once the data is:

```yaml
page:
  path: /dex/:kind
  title: "The {$param.kind} roster"           # until the data is here, and in the page table
  description: "Every slot of the kind {$param.kind}."
  head:
    title: "{$data.kind.display_name}"        # the h1 and the tab, once the data is here: "Earthquake"
    description: "Every {$data.kind.display_name} slot, {$data.kind.n_slots|number} of them."
  lede: "{$data.kind.holds}"                  # the line a reader sees, where it is not the description
  found: $data.kind                           # the page is there while this is so
  samples: [/dex/eq, /dex/active_region]      # addresses of it that kit check opens
data:
  kinds: { api: /api/v1/dex/kinds }
  kind: { from: $data.kinds, where: $item.kind == $param.kind }
layout:
  - prose: "It sorts by {$data.kind.sortable}."
```

- **`head`** is the page's name and description from its data. The h1 and the tab's title become the name, and
  the description is the head's (what a search engine reads). They are said once every read they rest on has
  answered; until then, and in the page table, `title` and `description` stand.
- **`head.index`** is whether a search engine may list the page, from its data: `index: not $data.hold` leaves a kind
  held back its own page, with `noindex`.
- **The app's own form for a tab** is `tab` in `src/app.config.ts`: words with `{name}`, a page's name, and `{app}`,
  the app's (`tab: "{name} - {app}"`). Every page's tab follows it, the kit's own Not here among them. Left out, it is
  the kit's: the name, a dot and the app.
- **`head.tab`** is the tab's whole title in the page's own form: `tab: "{$data.name} - {$data.kind.display_name} - an
  app"`. Without it the tab is the name, a dot and the app.
- **Words with a value missing are not said**. A `head.title`, `head.description`, `head.tab` or `lede` whose data has
  no value for one of its `{values}` is left unsaid, and the page's own `title` and `description` stand: a kind with
  no name has the h1 "The eq roster", not an empty one.
- **`lede`** is the line under the title where it should not be the description. Without it the line is the
  description, as before. Backticks in it are the code face, as in prose: ``lede: "What `kit gen` writes."``. The
  description's are not: it is also the page's line in a search engine, which has no code face.
- **`found`** is what must be so for the page to be there. Once the data it reads is here and it is not so (an id
  nothing has), the page is the app's **Not here** page, the tab says "Not here", and the head says `noindex`. It
  is not a line of the kit's under the page's own name.
- **A source that answers 404 is Not here too**, with nothing written, where its address carries a parameter of
  the page's path (`api: "/api/v1/dex/{$param.kind}"`): there is no such thing. A 404 from a source with no
  parameter in its address is a read that failed, said in the kit's line.
- **`samples`** are addresses of a page whose path has a parameter. `kit check` opens each in the steps that open
  every page, and `kit gen` writes what the page asks for at each into the page table, so the data-strict step
  holds a parameter page's reads too. A page with a parameter and no sample is still named as not opened.
- **A read that rests on the page's data is declared as what it may be**. A source with a `when`, a paged source whose
  `sortable` comes from data, and a source whose address carries a value from data cannot be said whole when the page
  is compiled. `kit gen` writes each form such a read may take into the page table's
  `may`, beside `reads`: with the order and without it, and `*` where a value comes from data
  (`/api/v1/families/*`). The data-strict step allows a read that is one of them and does not hold the page to
  making it. A source the page file alone decides stays in `reads`, held both ways. A roster was
  declared with its default order whatever the kind, and the check failed for a kind that did not sort by it.
  A page that made none of the reads it may make is said in a `note` line of the step, and not failed:
  a held kind rightly asks for no roster, and a slot page that never asked for its slot should be seen.
- **A sample address may hold a colon** (`/dex/cme/T09:54:00-CME-001`). Only a part that starts with
  `:` is a parameter. The data step skipped such an address without a word.
- These tell a browser, not the host: the address still answers 200 with the app's shell. A real 404 from the
  host is the NGINX template's `not_found`, which answers by the page table's addresses, not by what an id is.

### 2. data

```yaml
data:
  events: { static: events, export: EVENTS }                 # src/data/events.ts, its export EVENTS
  first:  { static: events, export: EVENTS, pointer: /0 }    # an RFC 6901 pointer into it
```

A static source is a named export of a module in `src/data/`, named by its file's name alone. `kit gen` fails when
the module or the export is not there. `mesh:` is reserved, and fails with "not in v0".

**In the reader's language**. A page file's own words are translated by the app's copy; its data may come in more than
one language too, with `lang:` on the source:

```yaml
page:
  path: /games
  title: Games
  description: Every game, in the reader's language.
data:
  games:  { static: games, export: GAMES, lang: { ja: GAMES_JA } }             # another export of the same module
  boards: { static: boards, export: BOARDS, lang: { ja: { static: boards-ja, export: BOARDS } } }
  notes:  { api: "/api/v1/{$lang}/notes", lang: [ja, es], label: the notes }   # or query: { hl: $lang }
layout:
  - prose: "{$data.notes.about}"
  - each: $data.boards
    do:
      - prose: "{$item.name}"
  - widget: Table
    rows: $data.games
    key: id
    cols:
      - { head: Game, field: name, link: "https://example.org/{$lang}/games/{$item.id}" }
```

- `lang:` names the languages there are **beside English**, by their ids (`ja`, `es`, `pt-br`). English is the source
  itself. A reader of `pt-br` is given `pt` where that is what there is.
- A static source's other languages have the same shape as its English, and the source's `pointer` unless they give
  their own. `kit gen` fails when a module or an export is not there. All of them are in the app's build.
- In an api source's address `$lang` is the language it is asked in: the reader's where `lang:` has it, else `en`. One
  that answers 404 in the reader's language is asked for again in English, so a server need only answer what it has.
  Any other failure is a failure, said with Try again as ever.
- Where a reader of another language is given English, **the page says so once**, in their language, at its top:
  "This page has words that are not in 日本語 yet. They are shown in English." No page writes that line.
- `$lang` anywhere else (a `when`, a column's `link`, words) is the language the page is read in, `en` or `ja`.
- `kit check` opens pages in English: the English address is the read a page is held to make, the others are reads it may.

**An api source** is live data: a GET of an address on the app's own host, read when the page opens and again whenever
a value in its address changes.

```yaml
page:
  path: /dex/:kind
  title: "About {$param.kind}"
  description: "What the kind {$param.kind} holds."
data:
  about:
    api: "/api/v1/dex/{$param.kind}/about"     # a path from "/", with parameters of the page's path and its state
    query: { q: $state.q, per: 5 }             # the rest of the address: written, or a parameter or a state
    pointer: /summary                          # what $data.about is: a pointer into the answer
    label: the kind                            # what is being read, for the kit's line: "Reading the kind"
    snapshot: { static: kinds, export: ABOUT } # shown until the answer comes
state:
  q: { type: text }
layout:
  - prose: "It holds {$data.about.n_slots|number} slots."
```

- **A `set` in the query** is its picks with commas, as the page's own address has them (`query: { project:
  $state.project }` asks `?project=a%2Cb`, which a server reads as `a,b`), and is left out when nothing is picked. It
  cannot be a part of the path.
- **Nothing but a same-origin GET can be written.** There is no method, host, header or body to say. The path
  starts with `/`, has no `?` or `#` (that is `query`), and no part that is `.` or `..`.
- **A value in the address is one inert part of it.** It is a parameter (`$param.id`), a state (`$state.q`) or a value
  of another source's data (`$data.kind.family`), written as it is, and the page writes it as one encoded part of the
  path: `a/b?x=1` is asked as `a%2Fb%3Fx%3D1`. A value that is empty, `.` or `.` would change which path is asked, so
  then nothing is asked at all.
- **What was read stays while the next is read, where it is the same thing.** A filter, a page or an order in `query`
  keeps the rows shown. Another record's answer is never shown under this one's address. A record is named by the
  path; by a `$param` in the query; and by a `$state` in the query, where the page reads the answer's fields and no
  list in it, or where the key is `id`. Any other record chosen by state belongs in the path:
  `/api/v1/slots/{$state.x}`. A state that a `Filter`, `Pills` or a `Seg` on the page sets to what it carries is a
  filter, so totals stay while a reader types; under the key `id` it names a record all the same. A value of another
  source's data names a record in the path or under the key `id`.
- **A value from another source's data** makes the source wait for that answer: it asks nothing until it is here,
  and says nothing meanwhile. It is never the source's own answer, and one step is as far as it goes (a source may
  not take a value from one that itself waits). A page with such a source declares no read for the check's
  data-strict step: what it asks is not known until the data is here.
- **The kit draws what a reader meets, not the page.** A block of the layout's first level that reads the source
  waits for it, and above the first such block stands one line of the kit's:

  | State | The line | The block |
  |---|---|---|
  | reading | "Reading the kind" | not drawn yet, or the snapshot |
  | slow (4 s) | "Still reading the kind. It is taking longer than usual." | the same |
  | answered | none | drawn from the answer |
  | failed | "Could not read the kind: the server answered 500." and a Try again button | not drawn, or what was shown before |
  | 429 | "Too many requests just now. Reading the kind again in 12 s.", counted down | the same; it is read again by itself |
  | wrong shape | "Could not read the kind: the answer was not the list this page reads." and Try again | not drawn, or what was shown before |
  | no address | "Could not read the kind: the address is not one this page may read.", with no Try again: asking again would ask nothing | not drawn |
  | no rows | "Nothing to show: the kind held no rows." | drawn, with nothing in it |

  The seconds are the server's `Retry-After`, held to 1 s .. 5 min, and 10 s when it names none. A block that
  reads no api source is drawn at once. The words are the kit's, in English, Spanish and Japanese.
- **A declared read counts for the data-strict step.** For a page whose path has no parameter, `kit gen` writes
  what the page asks at its default state into the page's table entry (`reads`), which `kit check` holds to what
  the page really asks. A source no block reads is never asked, and is not declared.
- An answer is JSON. One that is not is a failure ("the answer was not data"), as is a redirect.
- **An answer is held to what the page reads it as**, so a page is never left blank. A source read whole as a list
  (`each: $data.kinds`, a table's or a widget's rows) must answer a list; a source read only by its fields
  (`$data.about.n_slots`) must answer a map; a paged source's `rows` must be a list. An answer that is data and not
  that, such as an error's `{ "detail": ... }` where rows were read, is a failure said as one. A list with no rows is
  said by the kit's line too, unless every block that reads it has words of its own for none (an
  `each` with `empty:`, or a table).

**A source's own condition**. `when:` on an api source is what must be so for it to be asked:

```yaml
page:
  path: /dex/:kind
  title: "The {$param.kind} roster"
  description: "Every slot of the kind {$param.kind}."
data:
  kinds: { api: /api/v1/dex/kinds }
  kind: { from: $data.kinds, where: $item.kind == $param.kind }
  pins:
    api: "/api/v1/dex/{$param.kind}/pins"
    when: $data.kind.n_located >= 25        # a kind with no places is never asked for its pins
layout:
  - widget: GeoMap
    label: Where the slots are
    fit: true
    many: { each: $data.pins.pins, as: { id: $item.0, lon: $item.2, lat: $item.1, label: $item.0 } }
```

- While it is not so the source is not asked at all, nothing that reads it is drawn, and the kit's line says
  nothing. A `when` block in the layout does not do this: it hides what it holds, and the sources are still read.
- It reads the page's parameters, its state and other sources' data, never the source's own answer. A source that
  reads another's data waits for it: it asks nothing until that answer is here, and says nothing meanwhile (the
  source it waits on has its own line, which is the one that says a failure). One step is as far as waiting goes.

The condition may be worked out, and a source may take a value from another's answer:

```yaml
page:
  path: /dex/:kind
  title: "The {$param.kind} roster"
  description: "Every slot of the kind {$param.kind}."
data:
  kinds: { api: /api/v1/dex/kinds }
  kind: { from: $data.kinds, where: $item.kind == $param.kind }
  large: { from: $data.kinds, where: $item.n_slots >= 1000, all: true }
  pins:
    api: "/api/v1/dex/{$param.kind}/pins"
    # 25 places or more, and 5 percent or more of the kind's slots
    when: $data.kind.n_located >= 25 and $data.kind.n_located * 20 >= $data.kind.n_slots
  family: { api: "/api/v1/dex/families/{$data.kind.family}" }
layout:
  - prose: "{$data.kind.n_slots - $data.kind.n_located|number} slots have no place. {count($data.large)} kinds hold a thousand slots or more."
  - prose: "{count($data.pins.pins)|number} places. {$data.family.note}"
```

**The first of several that says something** is a source made from the others: a slot's name, which is the first of
its keys that has one, and where it has none its kind and when it was. **Rows by the names of their columns** is
another: a track whose fixes are lists, beside the list of what each place is.

```yaml
page:
  path: /dex/:kind/:slot
  title: "Slot {$param.slot}"
  description: "One slot of the kind {$param.kind}."
  head:
    title: "{$data.name}"
    tab: "{$data.name} - {$data.kind.display_name} - Tremor"
  found: $data.kind
data:
  kinds: { api: /api/v1/dex/kinds }
  kind: { from: $data.kinds, where: $item.kind == $param.kind }
  slot: { api: "/api/v1/dex/{$param.kind}/{$param.slot}", when: $data.kind }
  started:
    first: [$data.slot.summary.start_utc, $data.slot.dossier.start_utc, $data.slot.dossier.origin_utc]
  name:
    first:
      - { keys: [name, object_name, title, station_name, site_id], of: [$data.slot.summary, $data.slot.dossier] }
      - "{$data.kind.display_name}, {$data.started|date}"
      - "{$data.kind.display_name} {$param.slot}"
    not: [UNNAMED, $param.slot]
  track: { from: $data.slot.dossier.track, columns: $data.slot.dossier.track_columns }
layout:
  - when: count($data.track) > 1
    do:
      - widget: GeoMap
        label: Its track
        fit: true
        many:
          each: $data.track
          as: { id: $item.time_utc, lon: "{first($item.lon, $item.longitude)}", lat: "{first($item.lat, $item.latitude)}", label: $item.time_utc }
  - when: count($data.slot.dossier.track) > 1 and count($data.track) == 0
    do:
      - prose: "This slot's track has no names for its columns, so it is not drawn."
```

- **`first:`** is a list tried in order. An entry is a value (`$data.slot.summary.start_utc`), words with values
  (said only when every value in them is there), or `{ keys, of }`: the fields of those names in those records, a
  record at a time (every key of the summary, then every key of the dossier). The first that is words or a number
  is the source. `not:` lists values that are passed over: words as they are (`UNNAMED`) or a value of the page
  (`$param.slot`, a slot whose only name is its id again). Where nothing says anything the source is nothing.
- It reads the sources written above it, so no two of them can rest on each other.
- **The head does not wait on a source that is off**. In the page above the slot is asked only for a kind there is.
  For a kind there is not, the slot is never asked, `found` is read all the same, and the page is Not here. The head
  waited for the slot for ever and the page drew its title over an empty body.
- **A list made from another can be picked from again**, where it is written above: the fixes of a track that have a
  wind (`windy: { from: $data.track, where: $item.wind_kt > 0, all: true }`), and the fix where the wind was greatest
  (`peak: { from: $data.track, where: $item.wind_kt == max($data.track.wind_kt) }`). A list is one made by `columns`
  or by `all: true`; one picked item is not picked from again.
- **`from:` with `columns:`** gives the rows of a list as records. Rows that are records already stay as they are.
  Rows that are lists become records by the names in `columns` (a list of names from the data). A list of lists
  with no names is no rows: a place is never read by guessing which position it is, and the page can say so, as
  above.

**A record's fields as rows, and a series for each numeric field** are two more sources made from the others: a slot's
facts, the rest of its record, and its readings over time.

```yaml
page:
  path: /dex/:kind/:slot
  title: "Slot {$param.slot}"
  description: "One slot of the kind {$param.kind}."
data:
  slot: { api: "/api/v1/dex/{$param.kind}/{$param.slot}" }
  facts:
    fields: [$data.slot.summary, $data.slot.dossier]
    keys:
      - { key: magnitude, label: Magnitude, text: "M{$item.value|round:1}", when: "$param.kind in ['eq', 'gfz_eq']" }
      - { key: magnitude, label: Magnitude, text: "{$item.value} {$item.record.magnitude_type}", when: $item.record.magnitude_type }
      - { key: magnitude, label: Magnitude }
      - { key: depth_km, label: Depth, text: "{$item.value|auto} km" }
      - { key: [n_obs, n_fixes], label: Observations, zero: false }
      - status
    limit: 4
  record:
    fields: [$data.slot.summary, $data.slot.dossier]
    rest: true
    hide: [kind, family, slot_id, name, track, track_columns]
    keys:
      - { key: ["*_id", "*year*"], text: "{$item.value}" }
    labels: { start_utc: Started, depth_km: Depth }
  track: { from: $data.slot.dossier.track, columns: $data.slot.dossier.track_columns }
  readings:
    series: $data.track
    x: [time_utc, time, date]
    not: [lat, lon, latitude, longitude, "*_id"]
    labels: { wind_kt: "Wind, kt", pressure_mb: "Pressure, mb" }
    limit: 3
layout:
  - widget: Stats
    label: Its facts
    children:
      - each: $data.facts
        key: key
        do:
          - { widget: Stat, k: "{$item.label}", v: "{$item.text}" }
  - when: count($data.readings) > 0
    do:
      - { widget: Plot, label: Its readings, series: $data.readings }
  - widget: Table
    rows: $data.record
    key: key
    cols:
      - { head: Field, field: label, lead: true }
      - { head: Value, field: text, wrap: true }
```

- **`fields:`** is a record, or several laid over each other (a later one's field over an earlier one's). Each row
  is `{ key, label, value, text }`. Without `rest` the rows are the fields `keys` names, in the order written;
  with `rest: true`, every field of the record in the record's own order. `limit` is how many at most.
- **An entry of `keys`** is a field's name, or `{ key, label, text, when, zero }`. `key` is a name, a pattern in
  which `*` is any run of characters (`*_id`), or a list of them. The first entry that is for a field, and whose
  `when` is so, says it. In `text` and `when`, `$item.value` is the field's value, `$item.key` its name, and
  `$item.record` the whole record, for a field beside it. `zero: false` leaves a 0 out: a count of nothing swept
  is not a measured zero.
- **A field with no entry**, or an entry with no `text`, is said by what it is (the `auto` formatter): a number
  grouped, a moment as its day and time, true as yes. So an id or a year that should read as written gets an entry
  whose text is the value alone (`"{$item.value}"`).
- **No row** for a field with nothing in it, one in `hide` (names written, or a list from data), one whose words
  come out blank, a record, or a list that holds records: those are drawn, not written.
- **`labels`** gives a field its words where no entry does; without them a row's label is the field's name.
- **`series:`** is a list of rows; the source is one series for each numeric field, as a Plot takes them. `x` is
  the field that is a row's x, or a list tried in order; a row with none is left out. The fields of `x`, those
  `not` names (names or patterns), and a field fewer than two rows have a number for, are no series. `only` gives
  just those fields, in that order.
- **`series:` with `by:`** groups the rows instead: one series for each value of the field `by` names, in the order
  the values first come, and a point for each row, its `x` and `y` from those fields. `label` and `id` name the fields
  a point's words and id are in. `as: points` (left out, points) or `line`. `only` lists the values to draw, in order,
  and `labels` gives a value its words: `{ series: $data.runs, by: mark, x: predicted, y: measured, label: name,
  labels: { loss: Loss } }`. A row with no `x`, or nothing in `by`, is left out; so is a dot with no `y`.
- **A missing reading is a gap.** Where a row has no number for a field, the series has a point with no `y`, and
  the Plot breaks its line there. It is the same for rows shaped with `as:`: a row whose `y` is missing is kept,
  with nothing for it, and is not dropped (dropping it joins the line over the gap). A row with no `x` is left out.
- **Stats** holds an `each`, or a `when`, whose blocks are each a Stat.
- **A day that is not in the calendar is no date**. `2020-02-30` and `2021-04-31T10:00:00Z` are said as they are
  written, by `auto`, `date` and `time` alike; a browser left to itself reads them as the first of the next month.
- **The records inside a record** are `nested: true` on a fields source, in place of `keys`: one row for each field
  that is itself a record, `{ key, label, rows }`, where `rows` are that record's own fields, said by what each is. So
  a fold for each, whatever they are called:

```yaml
page:
  path: /dex/:kind/:slot
  title: "Slot {$param.slot}"
  description: "One slot of the kind {$param.kind}."
data:
  slot: { api: "/api/v1/dex/{$param.kind}/{$param.slot}" }
  inside: { fields: [$data.slot.summary, $data.slot.dossier], nested: true, labels: { ga_crosswalk: Crosswalk } }
layout:
  - when: $data.slot.summary.magnitude
    do:
      - widget: Mag
        value: "{$data.slot.summary.magnitude|round:1}"
        band: "{$data.slot.summary.magnitude|band:4:6:7}"
  - each: $data.inside
    key: key
    do:
      - widget: Fold
        label: "{$item.label}"
        children:
          - widget: Table
            rows: $item.rows
            key: key
            cols:
              - { head: Field, field: label, lead: true }
              - { head: Value, field: text, wrap: true }
  - widget: Fold
    label: The slot as JSON
    children:
      - { widget: Code, label: The slot as JSON, text: "{$data.slot|json}" }
```

- **Fold** is a part of the page a reader opens: closed unless `open: true`. **Code** is words set as they are
  written; with `json` it is a value's JSON. **Mag** is a number as a badge in its band.

**A paged source** is a list the server gives a page at a time. The page and the order are ordinary states of
the page, kept in the address, and the source says which:

```yaml
page:
  path: /dex/:kind
  title: "The {$param.kind} roster"
  description: "Every slot of {$param.kind}, a page at a time."
data:
  roster:
    api: "/api/v1/dex/{$param.kind}"
    paged: { per: 25, page: $state.page, sort: $state.sort, as: offset }
    rows: /slots         # pointers into the answer: this page's rows ...
    total: /total        # ... and how many the server has in all
state:
  page: { type: number, default: 1 }
  sort: { type: text, default: "-start_utc" }
layout:
  - widget: Table
    rows: $data.roster
    key: slot_id
    cols:
      - { head: Name, field: name, sort: true }
```

**`$data.roster` is the whole answer**, not its rows: the rows are where `rows:` points (`$data.roster.slots`, and
the first of them `$data.roster.slots.0`), and the total is `$data.roster.total`. A table takes the source whole
(`rows: $data.roster`) and finds its rows itself.

`as: offset` asks with `limit` and `offset`; `as: page` with `page` and `per`. The order is sent as `sort`
(`-mag` is mag, high to low) and left out when the state is empty; `order: desc` sends it as `sort=mag` and
`desc=true` or `desc=false`, for a server that takes it that way. `rows` and `total` are `/rows` and `/total` unless
said. A paged source says none of those keys under `query`.

**A source read again on a timer**. `every:` on an api source is how many seconds it waits before it is read again, 5
at the least and a day (86400) at the most:

```yaml
data:
  status: { api: /api/v1/status, label: the status, every: 60 }
```

- The next read is due so many seconds after the last one **ended**, so a slow read is never started again on top of
  itself.
- Nothing is read while the page is hidden or the browser is offline. When the page is shown again, or the
  connection is back, a read that is overdue is made at once.
- A re-read is quiet. The page keeps what it shows, its focus and its scroll, and the kit's line says nothing, so a
  screen reader is told of no refresh. A change of state is said: a re-read that fails is the kit's line over what
  the page still shows, and the next that works takes it away. The same answer again changes nothing on the page.
- A server that answers 429 with how long to wait is not asked sooner than that.
- `kit check` holds the read like any other: it is in the page's `reads`.

**A list that keeps the reader's place**. A newest-first list that is read again moves under whoever is reading it.
`hold:` keeps it still:

```yaml
data:
  activity: { api: /api/v1/activity, label: the activity, every: 45, hold: { key: id, rows: /lines } }
```

- `key` is the field that tells its rows apart; `rows` is where the list is in what the source gives (left out, the
  source is the list). It goes with `every`, and not with `paged` or a feed (a feed holds its own list).
- While a reader is in a block that draws the source (a pointer over it, the focus in it, or its top above the
  screen), a row that would come in above or among those shown waits. The line over the list has a button that says
  how many ("3 new: show them"), and a screen reader is told once.
- A row that comes after the last one shown is let in, since it moves nothing. A row shown is drawn as it now is, and
  one that has gone from the list stays until the reader leaves.
- When the reader leaves, or presses the button, the list is as it was last read. A filter that changes the source's
  address brings another list, which is shown at once.
- A page written by hand has the same with `lib/heldrows` `useHeldRows(rows, keyOf)`, `HeldLine` and `FeedHold`.

**What an answer must hold, and how long it may take**:

```yaml
data:
  events: { api: /api/v1/events, label: the events, within: 10, must: { has: [/total], rows: [/events] } }
```

`must:` is what every answer has to hold, by pointers from what the source gives (after `pointer`): `has` is there and
not null, so an empty list passes and a missing one does not, and `rows` is a list with at least one row. An answer that
does not hold is a failed read: the kit's line says why, with Try again, and no block that reads the source is drawn,
unless the page has an earlier answer or a snapshot to show under the line.

`within:` is how many seconds an answer may take, 1 to 120, and 30 unless said. When they are up the read has failed, and
the kit's line offers Try again.

`kit check` opens the page at each sample address and fails it when an answer lacks what `must:` names or takes longer
than `within:`. A server that answers 429 again and again is asked after the wait it names, then twice that, and so on,
five times; after that the read has failed, and Try again is the reader's to press. A source on a timer (`every:`)
stops there too.

A source whose address holds words the reader has yet to type cannot be read when the page opens, and `kit check` fails
the page for it. Give the source a `when:` (`when: $state.q`), and nothing is asked until there is something to ask for.

**A feed**. A source that is a websocket on the app's own host, and whose data is the list of its last messages, the
newest first:

```yaml
page:
  path: /now
  title: Now
  description: What the instruments report, as it arrives.
data:
  ticker:
    feed: /api/v1/ws
    label: the ticker
    keep: 30
    needs: [title, timestamp]
    key: dedup_key
    start: "/api/v1/pulse/recent?limit=30"
    rows: /events
    only: { type: pulse }
    ping: { say: ping, every: 25 }
layout:
  - each: $data.ticker
    key: dedup_key
    empty: Nothing has been reported yet.
    do:
      - prose: "**{$item.title}** {$item.message}"
```

| Key | What it is |
|---|---|
| `feed` | A path on the app's own host, written whole: no scheme, no host, no value of the page's, no query, no `..`. The line is `wss` on an `https` page. |
| `keep` | How many of the newest messages the list holds: 1 to 500, 50 when left out. More than 500 is refused when the page file is read. |
| `needs` | The fields a message must have, with something said in each. A message that lacks one is left out and counted. |
| `key` | The one field that tells two messages apart, so one sent twice is drawn once. |
| `keys` | In place of `key`: what tells two messages apart, tried in order, each a field or several together (`keys: [dedup_key, [kind, latitude, longitude, event_timestamp]]`). |
| `time` | The field that holds a message's time, an ISO time or seconds or milliseconds since 1970. The list is ordered by it, the newest first. |
| `start` | An address on the app's own host read with a GET to fill the list, and read again each time the line comes back. Written whole, with its query. |
| `rows` | Where the list is in what `start` answers, a pointer. The answer itself when left out. |
| `only` | Which messages are the page's: a field and the value or values it may have (`only: { kind: [quake, alert] }`). The rest are passed over without a count: a welcome, a pong, another kind of event. |
| `ping` | A keep-alive, for a server that hangs up on a line that says nothing: a fixed word and how many seconds between two, 10 to 300; nothing is sent while the page is hidden or offline. The word is printable ASCII, 128 characters at the most. |
| `label` | What the feed is, in the kit's line ("the ticker"). |

- **The page listens.** The one thing it sends is its keep-alive, where the page file writes one: the same fixed word
  each time, as it is written, with no value in it. A page file has no other way to say anything to send.
- **Each message is held to its shape.** It must be JSON that is a record, with every field of `needs`, and no longer
  than 65,536 characters. One that is not is dropped and counted, never drawn; the kit's line says how many were left
  out. What a message says is drawn as words, like any value from data.
- **What came while the line was down is read again**, with `start`, each time the line comes back. Until that is here
  the kit's line says Reconnecting, not Live. What was corrected meanwhile has its corrected words, by `key` or
  `keys`. Where `start` is behind the feed and still says what a live message has since corrected, the correction
  stays. With no `start` there is nowhere to read it from, and it is missed.
- **The line that drops is tried again** after about 1 second, then 2, 4, 8, 16 and 30 at the most, each a little early
  or late so that many pages do not all return at once. The waits start afresh only after a line has stayed open for 5
  seconds, so a server that hangs up at once is called less and less. A page nobody is looking at does not keep trying; it tries
  when it is shown again. Offline, it waits for the connection.
- **The list does not move under a reader.** While a pointer is over the block that shows the feed, or the focus is in
  it, or the reader has scrolled past its top, new messages and corrections wait behind a line that says how many there are, with a button that shows them; they are shown
  about 2 seconds after the reader leaves. The line keeps the room it needs, so it never moves the list. Nothing in a
  feed is animated, so there is no motion to reduce.
- **The states are words in the kit's line**: connecting, live, the line dropped and is being tried again, reconnecting,
  offline, and that the earlier messages could not be read, with Try again. A screen reader is told of a change of
  state, and once of how many new messages wait, never of each message.
- **The host needs to pass a websocket on.** `kit nginx` writes a location of its own for each feed the app's pages
  declare, to wherever the app's own proxies send that path. A path that the app's `nginx.server` lines send is left
  to them: they pass the Upgrade and Connection headers themselves. Where those lines include a file, or have a
  pattern only nginx reads, the kit cannot see where the path goes: nginx chooses, and the websocket goes where it
  sends the path.
- `kit check` holds the feed: the page table says which feeds a page listens on (`feeds`, each with its keep-alive's
  word where it has one), and the page must open each, the line must stay open, the page must send nothing down it
  but that word, and it may open no other. The first list is one of the
  page's `reads`. `kit serve` and `kit check` pass a websocket through to the app's own API.

### 3. state

```yaml
state:
  q:     { type: text }                                        # ?q=...
  page:  { type: number, default: 1 }
  show:  { type: one-of, options: [all, reviewed] }            # the first option unless a default is given
  kind:  { type: set, options: [quake, flood], param: k }      # ?k=quake,flood
  shown: { type: number, in: local, default: 6 }               # the page's own; gone on a reload
```

- Types: `text`, `number`, `flag`, `one-of`, `set`.
- A state is kept in the address (a query parameter of its own name, or `param:`) unless it says `in: local`.
- A state at its default is not in the address, so a page at rest has a clean one.
- A value in the address the page does not know (a word for a number, an option it lacks) is the default. It is
  never an error.
- State in the address survives a reload, and Back and Forward step through it.

### 4. widget

```yaml
- widget: Stat
  k: Events
  v: "{count($data.events)|number}"
  note: made up
```

A widget is named by its entry in the registry. Its props are in "The widgets and their props", below. A prop is
one of:

| Written | It is |
|---|---|
| `Events`, `3`, `true` | a literal |
| `$data.name`, `$state.name`, `$item.field`, `$param.name` | a binding: the value itself |
| `"M{$item.mag\|round:1} near {$item.place}"` | text with values in it |
| `{ each: $data.events, where: ..., sort: -time, limit: 5 }` | for a list prop: the list, narrowed |

- A widget that holds blocks takes them as `children:`; one that holds words takes them as `text:`.
- `$$` at the start of words is a dollar sign of their own: `"$$5 a day"` is the words "$5 a day", not a binding.
- `{{` and `}}` in text are braces of their own: `"Write {{0}}"` is the words "Write {0}".
- A list from data that a widget reads fields of (Pills' items, HBars' rows) is made safe on the way: what is not a
  row is left out, and a field a row lacks is nothing, so one bad row cannot blank the page.

### 5. layout

`section`, `panel`, `split`, `stack`, `row`, `rail`, each a list of blocks, and `prose`.

```yaml
- split:
    - panel:
        title: The list            # section and panel may be a map: title, id, blocks
        blocks:
          - prose: |
              **Markdown**, drawn by the kit's Markdown in its safe mode.
    - rail:
        - widget: HBars
          label: Events of each kind
          rows: $data.events
```

| Word | Compiles to |
|---|---|
| `section` | `<section>` |
| `panel` | `<section class="panel">` |
| `stack` | `<div class="pg-stack">`: one under another |
| `row` | `<div class="pg-row">`: side by side, wrapping |
| `split` | `<div class="pg-split">`: two columns at a desk's width, one on a phone |
| `rail` | `<aside class="pg-rail">`: in a split, the narrow column |
| `prose` | the kit's `Markdown`, always `safe`: HTML in it is shown as text, but for `<br>` alone in a table's cell |

The `pg-` classes are in `styles/pages.css`, which the generated route table imports. A value filled into prose is
shown as it is: its marks are not obeyed, and an address in it is not made a link.

**What prose draws**. A section's `title` and the headings in prose are set as headings, a numbered list has its
numbers and a dotted one its dots, and a link that is the whole of its paragraph or its list item is 44 px tall (the
link rule, `docs/buttons.md`), with nothing to say for it. The rules have no specificity, so an app's own still win. A
`<br>` with nothing in it breaks the line inside a table's cell, where Markdown has no other way; anywhere else it is
text.

**A heading's address**. A heading in prose has an id of its own, so a page can be linked at a place:

```yaml
page:
  path: /tiles
  title: Tiles
  description: How a picture is made of tiles.
layout:
  - prose: |
      [To the palette](#palette)

      ## 6502's bus

      ## The palette {#palette}
```

- `{#palette}` at a heading's end is its id, and is not shown. **Write one wherever something links to it from another
  language**, and the same one in the translation (`{{#palette}}` there, as `src/gen/words.json` shows it). It is letters,
  digits, `-` and `_`. `{#...}` means this only in prose, at the end of a line.
- A heading with none has two ids. The kit's, as GitHub makes them: marks dropped (`6502s-bus`), a second "Why"
  `why-1`. And one that keeps every letter, marks as one hyphen: `6502-s-bus`, a second "Why" `why-2`. A Japanese
  heading, which had none before, has the second (`#タイル`). With three headings of the same words the two ways would
  meet at `why-2`: it is the third one, as it always was.
- Each prose block counts its own headings. A `section` has the `id` it is given.

A value may stand anywhere in prose: in words, in a link's words, in a link's address, in a title and in code. An
app's ids carry hyphens, and until then a hyphen in an address or in code came out as `&#45;`.

```yaml
page:
  path: /slot/:id
  title: "Slot {$param.id}"
  description: "One slot, {$param.id}."
layout:
  - prose: "See [the slot](/dex/tornado/{$param.id}), or `{$param.id}` as code."
```

- In a link's address a value is one part of the address: a hyphen, a dot, an underscore and a tilde as they are,
  every other mark and a space by its percent code (`/` as `%2F`). So `/dex/{$param.id}` with the id `a/b?x=1` goes
  to `/dex/a%2Fb%3Fx%3D1`, and a value adds no path, parameter, scheme or host of its own.
- A value that is the whole address, `[words]({$item.url})`, makes no link: the words alone are shown. An address
  from data is linked with the `link` formatter, which holds it to the addresses a reader may be sent to.
- In code and in a title a value is the text it is, whatever marks it has: a backtick in it does not end the code.

How it travels is in `lib/valuemarks.ts`: the compiler writes `R.proseValue(...)` for every value in prose.

### 6. each

```yaml
- each: $data.events
  where: $item.kind in $state.kind and $item.mag >= 5
  sort: [-time, place]       # "-" is high to low
  limit: $state.shown
  key: id                    # the field that tells the items apart
  empty: Nothing matches.
  do:
    - prose: "**{$item.place}**"
```

`thin: 2000` keeps at most that many, taken evenly through the list, the first and the last always
among them: a track of 4,724 fixes drawn as 2,000. It thins what `where` and `limit` leave, and a list prop's
each takes it too (`fixes: { each: $data.track, thin: 2000, as: { ... } }`).

### 7. when

```yaml
- when: count($state.kind) > 0
  do:
    - prose: A filter is on.
```

### 8. set

The only thing an event may do is give state a value.

```yaml
- widget: Pills
  label: Kinds
  items: $data.events
  picked: $state.kind
  on:
    toggle: { set: { kind: { toggle: $event }, shown: 6 } }   # several states in one step
    clear:  { set: { kind: [] } }
```

`$event` is what the event carries. `{ toggle: value }` puts a value into a set when it is out and takes it out
when it is in. One `set` is one change of the address: a new history entry, unless a state it changes is text (a
filter being typed), which replaces the entry. An event holds `set` and nothing beside it.

## Expressions

Closed. An expression is:

- a path: `$data.name`, `$state.name`, `$item.field`, `$param.name`, with `.field` steps (`$data.about.sources.0`;
  a step into a list by a name gives that field of every item);
- `$read.name`: when the page itself last read one of its api sources, a moment (see "When the page read it", under
  Formatters);
- `$lang`: the language the page is read in, `'en'` or `'ja'`, read whole;
- a number, `'words'`, `true`, `false`, `null`, a `[list]`;
- `==` `!=` `<` `<=` `>` `>=`;
- `+` `-` `*` `/`, on numbers: `*` and `/` before `+` and `-`, each from left to right, all of it before a comparison;
- `and`, `or`, `not`, and brackets;
- `in` (one of a list) and `contains` (case-blind);
- `count()` and `sum()`;
- `max()` and `min()`: the greatest and the least of a list. Of its numbers, where it has any
  (`max($data.track.wind_kt)`); else of its moments, given as written (`min($data.track.time_utc)`); else nothing.
  What is neither is passed over;
- `days(a, b)`: the days from the moment `a` to the moment `b`, a number (`{days(min($data.track.time_utc),
  max($data.track.time_utc))|round:1} days`); nothing where either is no moment;
- `first(a, b, ...)`: the first of them that says something, or nothing. Words that are not blank, any number (a 0
  too), true or false, a list with an item and a record with a field say something.
  `first($item.lat, $item.latitude)` reads a place named either way.

A prop takes an expression that is more than a path in braces: `lat: "{first($item.lat, $item.latitude)}"`,
`value: "{$item.n * 100 / $data.total}"`.

Nothing else is read as an expression: no other call, no function, no index but a path's. An expression is 2,000
characters at most, nests 24 deep at most and holds 24 operations of arithmetic at most.

**Arithmetic gives nothing where a number is missing.** `$data.kind.n_located * 20 >= $data.kind.n_slots` is "5
percent or more are located". Where either side is not a number (a count that is `null`, a field that is not there) or
the divisor is 0, the result is nothing, not 0, and a comparison with nothing is not so: a rule worked out from a
count that is missing does not hold, either way round, and `not` does not change that: the not of a comparison is the
opposite comparison, so with `n` missing neither `$data.kind.n > 25` nor
`not ($data.kind.n > 25)` is so. The not of a sum is that it is 0. The not of a value alone is that it is not
there: `not $data.hold` is so for a field the data does not have. Words count as a number only when they are
plain decimals (`"12"`, `"2.5"`); `"0x10"` and `"1e3"` are words, and give nothing. In words, nothing prints as nothing
(`{$data.kind.n_slots - $data.kind.n_located|number}`). Words, a list or true and false written on either side is
a fault when the page is read. A `-` straight after a value is a subtraction (`$item.a -3` is `$item.a - 3`).

## Formatters

Closed. Written after a value in text: `{value|name:argument}`, chained with `|`, eight at most.

| Formatter | Gives |
|---|---|
| `date`, `date:short`, `date:long` | a day in the reader's language, UTC |
| `time` | the time of day, UTC, 24 hours |
| `ago` | how long ago a moment was, in the reader's language: `just now`, `3 min ago`, `2 hours ago`, `5 days ago`. A page that uses it is drawn again every 15 s while it is shown, so the words keep up with the clock without a read |
| `local`, `local:date`, `local:time`, `local:both` | a moment in the reader's own zone, in their language and on their own clock: `Dec 17, 3:04 PM` (the day and the time, no year: for what is recent), `Dec 17, 2026`, `3:04 PM`, and `Dec 17, 3:04 PM (20:04 UTC)` with the UTC time after it |
| `number`, `number:2` | grouped digits, held to that many decimals |
| `round`, `round:1` | a number to that many decimals |
| `bytes` | a size: `1.5 kB` |
| `plural:event:events` | a count and its word |
| `cut:40` | the first 40 characters and an ellipsis |
| `upper` | upper case |
| `map:live=teal,down=ochre,*=grey` | a value to another, by an inline table |
| `band:4:6:7` | the band a number is in, by where each of the upper three starts: `low` below 4, `medium` from 4, `high` from 6, `critical` from 7; `unscored` for what is no number. It is what a Mag's `band` takes |
| `json` | the value as JSON, set out on lines, for a `Code` block; cut at 200,000 characters, and says so |
| `auto` | the value said by what it is: a number grouped, to three decimals at most; a moment as its day, and its time where it has one; true and false as yes and no; a list of plain values with commas between; words as they are |
| `link`, `link:the words` | a link to the value, where a place draws, when the value is a path of this site (`/dex/eq`); the words alone otherwise (it linked any http or https address the data held) |
| `outside:earthquake.usgs.gov` | a link to the value, where a place draws, only when it is an https address of exactly one of the hosts listed (up to 20, each written whole, with `:` between); the words alone otherwise |

Text carries `{value|formatter}` and nothing else in it is evaluated.

**Times**. A moment is an ISO time, a day or milliseconds since 1970; what is none of these is said as it is written,
and nothing says nothing. `date` and `time` say it in UTC, as they always have; `local` says it where the reader is;
`ago` says how long ago. A table's cell takes any of them as its `format:`, a word widget's text and prose take them
in braces:

```yaml
page:
  path: /visits
  title: Visits
  description: Who came, and when.
data:
  visits: { api: /api/v1/visits, label: the visits }
layout:
  - widget: Stats
    children:
      - { widget: Stat, k: The newest, v: "{$data.visits.newest|ago}" }
  - prose: "The first came on {$data.visits.first|local:both}."
  - widget: Table
    rows: $data.visits.rows
    key: ip
    cols:
      - { head: First, field: first, format: local }       # Dec 16, 8:04 AM, where the reader is
      - { head: Last, field: last, format: ago }           # 3 min ago, and 4 min ago a minute later
```

- `ago` is the words the kit's footer and `Fetched` use (`kit.ago`, in English, Spanish and Japanese). A moment in the
  future is `just now`.
- The clock draws the page again, not each cell: what the page shows is worked out again from what it has, and
  nothing is read. It stops while the page is hidden and draws at once when it is shown again.
- Columns that come from data (`- from: $data.columns`) take `date`, `time`, `number`, `bytes` and `round:N`, as
  before; `ago` and `local` are for columns the page file writes.

**When the page read it**. `$read.knocks` is the moment the page itself last read its api source `knocks` and was
answered: for an API whose answers carry no time of their own. It is a value like any other, so `Fetched` takes it as
its `at`, and `ago` or `local` say it in words:

```yaml
page:
  path: /knocks
  title: Knocks
  description: Who knocked, and when the page last asked.
data:
  knocks: { api: /api/v1/knocks, label: the knocks, every: 30 }
layout:
  - prose: "Read {$read.knocks|ago}."      # Read just now, and Read 1 min ago a minute later
  - widget: Fetched
    at: $read.knocks                      # the kit's line: Read 3 minutes ago, the exact time on it
```

- It stays true across re-reads: every read that is answered stamps it, a re-read on the source's timer that brings
  the same answer again too (the page is drawn again; nothing else on it changes). While the next read is out it is
  the last one's.
- Before the first answer there is none: `Fetched` draws nothing and `ago` says nothing. A read that fails keeps the
  last answer's time, as the page keeps showing that answer.
- It names an api source of the page, whole (`$read.knocks`, never `$read.knocks.at`). A feed is heard, not read, and
  has none.

## A page in a window, and the display widgets

Kit v0.3.324 put seven more of the kit's widgets in the registry. **PageWindow** is the one that opens more: another
page of this site (or another site's https page) shown live in a window with a short head, its title, a kicker, Go
there or In its own tab, and Leave where the page file handles it. Its frame is asked for only once it is shown, so a
window in a closed `Fold` waits for the reader's tap; and it is drawn only while a `when` holds, so a choice in the
page's state opens it and Leave sets the state back:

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
      - { widget: PageWindow, src: /rooms/kitchen, title: The kitchen, kicker: a room }
  - widget: Seg
    label: Open a room
    options: [{ id: none, label: None }, { id: kitchen, label: Kitchen }, { id: porch, label: Porch }]
    value: $state.room
    on:
      change: { set: { room: $event } }
  - when: $state.room != 'none'
    do:
      - widget: PageWindow
        src: "/rooms/{$state.room}"
        title: "The {$state.room}"
        on:
          leave: { set: { room: none } }
```

- **The address is held like any other.** Written whole it is this site's or an http or https one; with a value in
  it, the value is one encoded part; wholly from data, it is a page of this site only. One that comes out as no
  address is empty, and the window then has nothing to open: no frame, no link.
- A map's or a graph's pick is a choice too: `on: { pick: { set: { room: $event.id } } }`.

The other six draw readings from data: **Sparkline** (a run of readings as one small line, with a dashed rule where it
should be), **Lines** (a few series over the same steps; a missing reading is a gap), **Bars** (a count a day, a day
with no reading left empty), **HeatGrid** (counts in a grid of cells, row by row), **Meter** (a level against marks)
and **Progress** (a bar from 0 to 100 percent):

```yaml
page:
  path: /gauge
  title: The gauge
  description: The week's readings.
data:
  week: { static: gauge, export: WEEK }
layout:
  - { widget: Sparkline, label: Last ten readings, values: $data.week.readings, ideal: 22, idealLabel: where it should be }
  - { widget: Lines, label: Temperature, steps: $data.week.steps, series: $data.week.lines, unit: C, named: true }
  - { widget: Bars, label: Readings, days: $data.week.days }
  - { widget: HeatGrid, name: Visits by hour, cells: $data.week.cells, cols: 7, unit: visits }
  - widget: Meter
    label: The tank's level
    value: $data.week.level
    marks: [{ at: 0.5, label: Half }, { at: 0.9, label: Full }]
    valueText: "{$data.week.level * 100|round} percent full"
  - { widget: Progress, label: The nightly job, percent: $data.week.done }
```

A series' `values` keep their gaps (the registry's `gaps`: a missing reading stays missing, where elsewhere in a list
it is 0). Left out of v0, each for a reason the primer gives: Panels (its layout is a list of records, which no state
can hold), ReadPanel (a plate over a live view), Tiles (one word or a list, by `many`; made it two entries) and Steps
(a function decides each step).

## Tap a row, read more in a drawer, and the sheets

Kit v0.3.325 put eleven more in the registry. The three that open more are **Item**, **Tray** and **Press**:

- **Items** holds **Item**s, a list of rows a reader taps into. A row has a title, a line under it, a value at its end
  (`meta`), a tag, and one way in: `href` makes the whole row a link; `on: { press: ... }` makes it a button whose
  `$event` is the row's `id`; with neither it is a row to read. A row that opens is at least 44 px tall.
- **Tray** is a drawer on a phone, rising from the bottom, and a panel in the middle on a desk. It is drawn while the
  page's state says so (under a `when`, or an `each` that finds the row), and `on: { close: ... }` is needed: its close
  button, Escape and a tap on the dim each raise it, and the page file sets the state back. It always has its close
  button, and it needs a `label`, what a screen reader calls it.
- **Press** is a button that only changes what the page shows: it sets state and sends nothing. With `pressed` it is
  a toggle.

```yaml
page:
  path: /rooms
  title: Rooms
  description: Every room, a tap from its facts.
data:
  rooms: { static: rooms, export: ROOMS }
state:
  open: { type: text }
  notes: { type: flag, in: local }
layout:
  - widget: Items
    label: Rooms
    children:
      - each: $data.rooms
        key: id
        do:
          - widget: Item
            id: $item.id
            title: $item.name
            line: $item.line
            meta: $item.reading
            current: "{$item.id == $state.open}"
            on: { press: { set: { open: $event } } }
  - each: $data.rooms
    where: $item.id == $state.open
    do:
      - widget: Tray
        label: $item.name
        on: { close: { set: { open: "" } } }
        children:
          - { widget: Facts, label: What it reads, rows: $item.facts }
  - widget: Press
    label: The notes
    pressed: $state.notes
    on: { press: { set: { notes: "{not $state.notes}" } } }
  - when: $state.notes
    do:
      - prose: The notes are shown while the press is on.
```

- **The open row is in the address** (`?open=porch`): a link or a reload opens on its drawer, and an id no row has
  opens nothing. A text state replaces the address's entry rather than adding one, so a browser's Back leaves the
  page; a phone's back closes the drawer, as the dialog's own cancel.
- **The drawer finds its row with `each ... where`,** so it is drawn only for a row that is there.

The other eight: **Facts** (a key-and-value sheet: a name and its value a line, two columns even on a phone; a
missing value is empty, not 0; with `a` and `b`, or a second value `b` on a row, two things compared), **Cards**
(a grid of **PictureCard**s, three across on a desk and one under another on a phone; a card's picture from data is
this site's, or none), **PillsOne** (one of many, with the pills' look and counts), **Tiles** and **TilesMany** (big
tiles to pick one, or to toggle several in a set), and **Fetched** (when the data was read):

```yaml
page:
  path: /pumps
  title: Pumps
  description: Two pumps compared, and the rest of the shop.
data:
  shop: { static: shop, export: SHOP }
state:
  measure: { type: one-of, options: [flow, power] }
  size: { type: one-of, options: [small, large] }
  extras: { type: set, options: [lid, wheels], in: local }
layout:
  - { widget: Facts, label: The old pump and the new, a: Old, b: New, rows: $data.shop.pumps }
  - widget: Cards
    label: The range
    children:
      - each: $data.shop.cards
        do:
          - widget: PictureCard
            title: $item.title
            line: $item.line
            picture: $item.picture
            href: $item.href
            children:
              - { widget: Tag, small: true, text: "{$item.kind}" }
  - { widget: PillsOne, label: Measure, items: $data.shop.measures, value: $state.measure, on: { change: { set: { measure: $event } } } }
  - { widget: Tiles, label: How big, options: $data.shop.sizes, value: $state.size, on: { pick: { set: { size: $event } } } }
  - { widget: TilesMany, label: What it has, options: $data.shop.extras, value: $state.extras, on: { pick: { set: { extras: { toggle: $event } } } } }
  - { widget: Fetched, at: $data.shop.read }
```

A word widget's `text:` with a value in it takes braces (`text: "{$item.kind}"`); so do a panel's or a section's
title, a caption and every other place that takes words. A bare `$item.kind` there is refused; until then it was
printed as it is written. Left out of this batch: the presses that send or call (PressButton, WorkButton, ActionGroup,
Confirm), since a page file does not write; Steps, whose `canNext` is a function; and Panels, which came next.

## Panels the reader arranges

Kit v0.3.326 put **Panels** in the registry, with **Panel** for each of its panels. The reader puts the panels in
their own order, and at a desk's width their own sizes: a tap on a panel's handle picks it up and a tap on another
panel puts it there, a drag does both, arrow keys and Home and End move it, and a live line says each move. On a phone
it is one column, so only the order shows there.

**The layout is no page state.** It is kept for the reader as the app's preference `desk.<keep>`, under the name the
page file gives, in this browser. It is not in the address: a shared link does not rearrange someone else's
desk, and Back does not undo a move. The page's own state says only whether the reader is arranging:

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

- **`keep` is written whole** (lower-case letters, digits and dashes, a letter first, 30 at most), never bound, and
  no two Panels in an app share one: `kit gen` says which two.
- **The panels are written out,** each a `Panel` with an `id` of its own, a `title`, and the width (`w`) and height
  (`h`) it starts at, in columns and rows; no `each` or `when` makes them, since the kept layout names them by id. A
  Panel stands only straight inside a Panels.
- **Until the reader arranges,** the layout is the panels in the order written at their sizes. A panel added to the
  page later joins at the end; one taken out is dropped from the kept layout, never an error.
- `tray: true` lets the reader take a panel off the page into a tray, and put it back.

## Empty states, notes, timelines, how-tos and galleries

Kit v0.3.327 put five new components in the registry, for shapes that had no widget:

- **Empty** holds a part's place when it has nothing to show: a title, a line, and a way on (`href` and `link`, a
  quiet press 44 px tall). Put it under a `when` that counts the list.
- **Note** is a callout in a tone, `info`, `warn` or `alert`, each with its own glyph, border and word said first, so
  colour is never the only sign. Its words are `text:`, and a `title` is optional.
- **Timeline** is things that happened, newest first, in one column: `when` (a moment as ISO words, which it sorts
  by), `said` (the time as the reader reads it, `{$item.when|date}`), `title`, `line`, `tag` and `tone`. An item whose
  `when` is no moment keeps its place after the rest.
- **HowTo** is the numbered steps of a how-to, each a `title`, its `text`, and a `picture` (this site's) with its
  `alt` where one helps.
- **Gallery** is pictures as small squares (`shape`), each a press at least 44 px across that opens the picture whole
  in a Tray with its caption, which of how many, and Previous and Next. Which picture is open is the gallery's own, as
  a fold's open is: no page state, nothing in the address. A picture with no address is left out.

```yaml
page:
  path: /pump
  title: The pump
  description: What happened to the pump, and how to fit its gauge.
data:
  pump: { static: pump, export: PUMP }
layout:
  - when: count($data.pump.outages) == 0
    do:
      - { widget: Empty, title: No outages this week, line: The last one was on 2 December., href: /outages, link: Every outage }
  - { widget: Note, tone: warn, title: Before you start, text: Turn the water off first. }
  - widget: Timeline
    label: The pump's log
    items: { each: $data.pump.log, as: { when: $item.at, said: "{$item.at|date}", title: $item.what, tag: $item.state } }
  - { widget: HowTo, label: Fit the gauge, steps: $data.pump.steps }
  - { widget: Gallery, label: The pump, pictures: $data.pump.pictures }
```

None of the five has an event: each draws what its data gives it.

## Picking a widget: kit pick

v0.3.329. An agent looks a widget up rather than choosing by taste. `src/registry/shapes.ts` is a closed list of
shapes of content (a list a reader taps into, a few headline numbers, a key-and-value sheet, events in time order, a
choice of one, and the rest), and `src/registry/pick.ts`, the widget index, says for every widget of the registry the
shapes it shows with its rank for each, the fields its data needs (where each sits in its props and what it holds), its
footprint on a phone, how many it shows before it crowds, and when to pick it. `test/pick.test.ts` holds the index to
the registry and the shapes: a widget with no entry, a shape not in the list, a field the widget does not have or two
widgets sharing a rank fails.

```
kit pick --list                                   the shapes, the field kinds and the footprints
kit pick events                                   the widgets for things that happened, best first
kit pick choose-one --count 6                     ranked for six choices: Seg crowds past four
kit pick tap-list --fields title,picture,link     ranked for data with those kinds of field: Cards first
kit pick events --json                            the same as JSON, for an agent
```

- **`--count N`**: a widget that crowds past N, or pays only from more than N, goes after those that fit, and says
  why.
- **`--fields a,b,c`**: the kinds of field the data has (`id`, `title`, `text`, `number`, `numbers`, `time`,
  `picture`, `link`, `tone`, `place`, `ends`), not their names. A widget that needs a kind the data lacks goes after;
  of the rest, the one that shows more of the data's fields goes first, then the shape's own rank.
- It is a table lookup with no model: the same question prints the same bytes, and the test holds that.
- **From an app's checkout**: `bunx kit pick events`. It runs the app's own kit (`kit` is the kit
  dependency's bin, in `node_modules/.bin`, which `bunx` and the app's `package.json` scripts find), so the app's kit
  must be v0.3.329 or later. From the kit's own checkout: `bun bin/kit.ts pick events`. `kit` alone is on no PATH, and
  needs none.
- The primer's widget table and its which-one lines are written from the index (`bun bin/pick.ts --write-primer` in
  the kit), and the primer's test fails when they differ.
- **kit check's note.** Where a page file writes out enough to tell what a widget shows, and the index ranks another
  widget first for it that fits, kit check says so in a `note` line in the page files' step: a `Table` of two columns
  (`key-values`: `Facts`), a `Seg`, `PillsOne`, `Tiles`, `TilesMany` or `Pills` whose choices are written out (their
  count), and a `Stats` of written-out `Stat`s. A list the page binds says nothing of its length and is not read. The
  note never fails a check.

## The widgets and their props

`src/registry/` has one entry a widget: its name, its props with their types, which props take a binding, its
events and what each carries, and what stands inside it. `kit gen` reads a widget from its entry alone.
`test/registry.test.ts` reads each widget's TypeScript props with the compiler and fails when an entry disagrees.
The tables below are written from the registry (`bun bin/pagelang/reference.ts`), and a test fails when they are
not what it writes.

Two widgets are compiled specially:

- **Table** shows rows the page holds. A cell is one of four kinds:

```yaml
- widget: Table
  rows: $data.events
  key: id
  cols:
    - { head: Place, field: place }                                      # a field
    - { head: Magnitude, field: mag, format: "round:1", num: true }      # a field through a formatter
    - { head: Where, field: place, key: where, link: "/events?kind={$item.kind}" }   # a link
    - { head: Status, field: status, tag: { reviewed: teal }, else: grey, words: { reviewed: Reviewed } }   # a tag by a map
```

  Rows that no one field tells apart take a key of several together: `key: [card, says]`.
  Two columns of one field need a `key` each to tell them apart. With `page` and `sort` bound to state, and `on: {
  page: ..., sort: ... }` setting them, its page and its order are in the address, a column with `sort: true` has a
  sorting head, and the line under it is Previous, Page 2 of 5, Next. A sort kept as a `one-of` state needs an
  option for each sorting column, both ways (`mag` and `-mag`). With neither, the table shows every row it is given.

  **Cells that say more**. Three more things a column may say, for what an API gives in pieces:

```yaml
page:
  path: /knocks
  title: Knocks
  description: Who knocked, by address.
state:
  sort: { type: one-of, options: ["-share", share], default: "-share" }
data:
  knocks: { api: /api/v1/knocks, label: the knocks }
layout:
  - widget: Table
    rows: $data.knocks.rows
    key: ip
    sort: $state.sort
    on:
      sort: { set: { sort: $event } }
    cols:
      - { head: Address, field: ip }
      - { head: Path, field: path, none: (no path) }                            # words where the value is empty
      - { head: Network, key: network, text: "{$item.as_org} AS{$item.asn}", none: unknown }   # words with values in them
      - head: Share
        key: share
        value: "$item.hits * 100 / $data.knocks.total"                         # worked out from the row: it sorts
        text: "{$item.hits * 100 / $data.knocks.total|round:1}%"               # and is shown as these words
        num: true
        sort: true
```

  - **`none:`** is the words a cell says where its value is empty: missing, null, blank words, an empty list or
    record (0 and false say something). They are the page's words, with a key like any other, translated with the
    rest, and with no value in braces. A column with a field takes them with a formatter, a link, an outside link, a
    tag or `or:` (none only where every field in its place is empty too); a `text` column says them where none of
    the values in its words says anything.
  - **`text:`** is the cell's words with the row's values in braces, each through its own formatter (`{$item.share|round:1}`),
    in place of a field: two fields joined, a unit after a number. It has no `format`, `link`, `tag`, `outside` or
    `or`, and needs a `key` (it has no field to name it). Words with no `$item` in them are the same in every row,
    and are refused: they belong in the head.
  - **`value:`** is an expression on the row (and the page: `$data`, `$state`), shown through the column's `format`
    as a field is: a percentage the API does not give, a difference of two counts. It needs a `key`. With `text:`
    beside it, the text is shown and the value is what the column sorts by.
  - A column of `text` or `value` with `sort: true` sorts a table the page orders (`sort` bound to state) by what it
    works out: the value, or else its words. A paged api source is ordered by the server, which cannot sort by what
    the page works out: such a column is refused its `sort` there.
  - Columns that come from data (`- from:`) take none of the three.

  **Words and links in one cell**. `parts: true` on a column says its field is a list the row holds:
  words, and `{ text, href }` for words that are a link, drawn one after another, with `between:` (a mark and its
  spaces, `" · "`) between them. So a definition with links in it is one cell, and so are three links. A link goes to a
  path or a place of this site, or to an https address of a host in `outside: { hosts: [github.com] }`; any other is
  its words, and a part with no words is left out. A field that is words and no list is said as it is. Such a column
  takes `none:` and does not sort.

  **A press in a row**. `press: { set: { open: $item.id } }` on a column makes the cell's own words a
  button that sets the page's state from its row, so a row opens a drawer (`each` the rows `where: $item.id ==
  $state.open`, with a `Tray` in it). It goes with a field, a formatter, `text` or `value`, and not with a link, a tag
  or `parts`; an empty cell is no button. It changes the page and nothing on a server.

  **A caption that says what the heading above says.** `captionHidden: true` with `caption:` keeps the table's name for a
  screen reader and does not draw it.

  **A row's own address**. `id: <field>` on the Table names the field whose value is each row's own id,
  so `/glossary#split` opens at the row whose id is `split`: once its data has come, on the page of the list it is on,
  marked, with the keyboard at it. The state that keeps the page is left as it was; a press of Previous, Next or a head
  goes on from there and drops the row from the address. A row a filter leaves out is not looked for, and a list the
  server pages (`paged:`) finds a row only on the page it is showing.

  **An outside link**. A cell's `link:` starts with an address the page file writes, and that rule
  stays. The one addition is for an address the API gives, such as an earthquake's page at the USGS: a column says
  `outside:` and names the hosts it may point to, each written whole.

```yaml
- widget: Table
  rows: $data.events                 # a record's rows, in a slot page: { key, label, value, text }
  key: key
  cols:
    - { head: Field, field: label, lead: true }
    - { head: Value, field: text, outside: { from: value, hosts: [earthquake.usgs.gov, echo.epa.gov] } }
```

  - `from` is the row's field that holds the address; left out, it is the column's own field. The cell's words
    are its own (its field, through its formatter).
  - The value is a link only when it is written as `https://`, then exactly one of the listed hosts, then nothing
    or a `/`, `?` or `#`, with no user, password or port, and in plain characters with no blank or backslash.
    Nothing is put right on the way: a host in capitals, a host with a dot after it, a host that only starts with
    a listed one, a host in other letters that look the same, `http`, any other scheme, a relative address and a
    value that is no address are each the cell's words, unlinked.
  - It is drawn as leaving the site: a mark after its words, "leaves this site for earthquake.usgs.gov" for a
    screen reader, and `rel="noopener noreferrer"`, so the other site is told nothing of this page.
  - A host is a plain name in lower-case letters. There is no wildcard, and no scheme, port, path, numbered address
    or `xn--` name in the list; 20 hosts at most. `outside` does not go with `link` or with a tag.
  - The link's address is the browser's own reading of the value, not the value's letters: `https://example.org`
    is linked as `https://example.org/`. What is held and what is linked are the same address.

  **One rule for an address a value has a part in**. A value from data may stand only:

  - in the path, the query or the fragment of an address whose scheme and whole host the page file wrote, after a
    `/`, `?` or `#` that it wrote too: `link: "https://example.org/x/{$item.id}"`;
  - in an address of this site that the page file began: `link: "/dex/{$item.id}"`;
  - whole, where it is a path of this site: `href: $data.kind.page`, `{$item.page|link}`;
  - through the outside rule, with its hosts listed: a column's `outside:`, the `outside` formatter, and
    `outside:` on a Markdown, a SourceChip, a Band, a Provenance, a GeoMap or a Graph.

  Anything else is words, and a picture is not asked.

  - **Refused when the page file is read:** a value where the host is (`https://{$item.h}/x`), straight after a
    written host (`https://example.com{$item.tail}/x`, where a tail of `.evil.example` would make the host
    `example.com.evil.example`), or as the scheme. This holds for a table's `link`, for a Band's, a chip's and a
    Hero's address written with a value in it, and for every link and picture in prose: one written out, a bare
    address, and a link by reference.
  - **Held when the page is drawn:** an address that is a value whole. A Band's `href`, a SourceChip's `href`, a
    Hero's `mark`, a snapshot's `url`, a map point's and a graph node's `href` in rows from data, and the `link`
    formatter are a link, or a picture, only for a path of this site.
  - **A widget's own `outside:`** opens its addresses from data to the hosts it lists, each written whole as a
    column's are: `{ widget: SourceChip, source: USGS, href: $data.slot.url, outside: [earthquake.usgs.gov] }`.
    A SourceChip, a Band, a Provenance (its snapshot's file), a GeoMap (its points) and a Graph (its nodes) take
    it. The value is then a link when it is a path of this site or an https address of exactly a listed host, and
    words otherwise. A picture takes no list: a Hero's `mark` from data is this site's or none.
  - **A link that leaves the site is drawn one way** by all of them: `rel="noopener noreferrer"`, one arrow that a
    screen reader is not given, and "leaves this site for earthquake.usgs.gov" for a reader in its place.
  - **Markdown that is a value from data** (a Markdown widget whose `md` is or holds a value) links only to this
    site, and to the hosts its `outside:` lists; a bare address and a link by reference are held the same. Markdown
    the page file wrote whole links as it says, and a link to another site carries `rel="noopener noreferrer"`.
- **Paging** is the line under a list shown some at a time. It counts the list it is given (`of:`) and sets the
  state that says how many are shown.

<!-- registry:start -->
### Stat

One measured number: its name, the number, its unit, a line under it. `components/Stat`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `k` | words, which may hold a link | yes | yes |
| `v` | words, which may hold a link | yes | yes |
| `unit` | words | no | yes |
| `note` | words, which may hold a link | no | yes |

No events.

### Stats

A row of Stat that wraps. `components/Stat`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `label` | words | no | yes |
| `children` | the blocks inside it (only Stat) | yes |  |

No events.

### Tag

A small label in one of the kit's six tones. `components/Tag`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `tone` | one of blue, ochre, teal, grey, deep, tint | no | yes |
| `small` | true or false | no | no |
| `title` | words | no | yes |
| `text` | its words, which may hold a link | yes | yes |

No events.

### HealthTag

Whether something works: live, warn, fail or quiet, by glyph and word. `components/HealthTag`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `state` | one of live, warn, fail, quiet | yes | yes |
| `title` | words | no | yes |
| `small` | true or false | no | no |
| `text` | its words, which may hold a link | no | yes |

No events.

### StatusTag

What kind of number it is: measured, model or wild. `components/StatusTag`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `kind` | one of measured, model, wild | yes | yes |

No events.

### Table

Rows as a table (a card a row on a phone): rows the page holds, its page and its order kept in state; or, with rows that are a paged api source, a list the server gives a page at a time (server-paged: Previous, Next, the total from the answer). `components/Table`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `rows` | the rows: a binding to a list, or `{ each, where, sort, limit }`; or a paged api source whole (`$data.roster`), which makes it a server-paged table | yes | yes |
| `key` | the field that tells the rows apart, or several together (`[card, says]`) | yes | no |
| `id` | a name | no | no |
| `cols` | a list of columns (above) | yes | no |
| `per` | rows a page (25 unless said); needs `page` | no | no |
| `page` | the state that keeps the page | no | yes |
| `sort` | the state that keeps the order | no | yes |
| `sortable` | with a paged source: the keys the server sorts by, from the answer; only those columns' heads sort | no | yes |
| `unit` | two words, one and many | no | no |
| `empty` | words, which may hold a link | no | yes |
| `caption` | words, which may hold a link | no | yes |
| `captionHidden` | true or false | no | no |

Events, under `on:`: `page` (`$event` is a number, needed with `page`), `sort` (`$event` is words, needed with `sort`).

### Paging

The line under a list shown some at a time: how many of how many, Show more, All. `components/Table`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `of` | the list it counts: a binding, or `{ each, where }` | yes | yes |
| `shown` | the state that keeps how many are shown | yes | yes |
| `step` | how many more a press shows (25 unless said) | no | no |
| `unit` | two words, one and many | no | no |

Events, under `on:`: `shown` (`$event` is a number, needed).

### Pills

A row of toggles with counts that sets a filter: All, then one a kind. `components/Pills`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `items` | a list of maps: id, label, n, title? | yes | yes |
| `picked` | a list of names | yes | yes |
| `label` | words | yes | yes |
| `all` | words | no | yes |
| `total` | a number | no | yes |

Events, under `on:`: `toggle` (`$event` is words, needed), `clear` (carries nothing, needed).

### Seg

One choice of a few, as a row of buttons. `components/Fields`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `label` | words | yes | yes |
| `options` | a list of maps: id, label | yes | yes |
| `value` | a name | yes | yes |
| `hideLabel` | true or false | no | no |

Events, under `on:`: `change` (`$event` is words, needed).

### HBars

A few named numbers as bars across, the longest first. `components/Charts`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `rows` | a list of maps: label, value, note? | yes | yes |
| `label` | words | yes | yes |
| `unit` | words | no | yes |
| `max` | a number | no | yes |

No events.

### Markdown

Markdown drawn as the kit draws it, in its safe mode: HTML in it is shown as text. `components/Markdown`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `md` | words | yes | yes |
| `math` | true or false | no | no |
| `outside` | a list of names | no | no |

No events.

### Band

A block in a story's own colours (one of the app's accents). `components/Band`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `accent` | a name | yes | yes |
| `as` | one of div, section, a, header, article | no | no |
| `href` | an address | no | yes |
| `children` | the blocks inside it | yes |  |

No events.

### Hero

The app's mark beside a page's first words. `components/Hero`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `mark` | an address | no | yes |
| `size` | a number | no | no |
| `children` | the blocks inside it | yes |  |

No events.

### KindBadge

One of the app's kinds of event: its glyph in its colour, and its name. `components/KindBadge`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `kind` | a name | yes | yes |
| `severity` | a number | no | yes |
| `time` | a name | no | yes |
| `chip` | true or false | no | no |
| `small` | true or false | no | no |
| `text` | its words, which may hold a link | no | yes |

No events.

### Mag

A magnitude as a badge: the number in a block that grows with its band, the band said in words. `components/Mag`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `value` | a number or words | yes | yes |
| `band` | one of low, medium, high, critical, unscored | yes | yes |
| `small` | true or false | no | no |

No events.

### Fold

A part of the page a reader opens: its name on a line, what it holds under it. `components/Fold`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `label` | words | yes | yes |
| `open` | true or false | no | no |
| `children` | the blocks inside it | yes |  |

No events.

### Code

Words set as they are written, in the code face: a value as JSON, a command. `components/Code`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `label` | words | no | yes |
| `text` | its words, which may hold a link | yes | yes |

No events.

### SourceChip

A number's source, right beside the number. `components/SourceChip`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `source` | words | yes | yes |
| `licence` | words | no | yes |
| `href` | an address | no | yes |
| `at` | a name | no | yes |

No events.

### Provenance

Where a page's numbers come from: who measured them, the licence, the snapshot. `components/Provenance`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `sources` | a list of words | yes | yes |
| `licence` | words | no | yes |
| `organizedBy` | words | no | yes |
| `snapshot` | a map: date, rows?, bytes?, url?, unit? | no | yes |
| `span` | a map: start, end | no | yes |
| `sha256` | a name | no | yes |
| `note` | words | no | yes |
| `title` | words | no | yes |

No events.

### Filter

A text filter field over a list the page holds. `components/FilterField`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `label` | words | yes | yes |
| `value` | words | yes | yes |
| `placeholder` | words | no | yes |
| `id` | a name | no | no |

Events, under `on:`: `change` (`$event` is words, needed).

### GeoMap

A map of the Earth that turns and zooms: one pin or a handful (points), tens of thousands drawn as density far out (many), tracks through their fixes coloured on a scale (lines). `components/GeoMap`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `label` | words | yes | yes |
| `points` | a list of maps: id, lon, lat, label, sub?, href?, tone?, r? | no | yes |
| `many` | a list of maps: id, lon, lat, label, sub?, href?, tone?, r? | no | yes |
| `lines` | a list of maps: id, label, fixes (a list of maps: lon, lat, v?, label?) | no | yes |
| `areas` | a list of maps: id, label, sub?, rings (a list of words), tone? | no | yes |
| `scale` | a map: min, max, unit?, label | no | yes |
| `center` | two numbers | no | yes |
| `zoom` | a number | no | yes |
| `height` | a number | no | no |
| `fit` | true or false | no | no |
| `picked` | a name | no | yes |

Events, under `on:`: `pick` (`$event` is a record: one field of it is read, `$event.id`).

### Plot

Readings against time or against a value: lines or dots, one scale or a left and a right one, with marked moments, shaded ranges and reference lines. `components/Plot`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `label` | words | yes | yes |
| `series` | a list of maps: name, points (a list of maps: x, y, label?, id?, lo?, hi?, href?), axis?, kind?, colour?, dash?, labels? | yes | yes |
| `x` | a map: kind?, label?, unit?, min?, max?, ticks? (a list of maps: at, label) | no | yes |
| `y` | a map: kind?, label?, unit?, min?, max? | no | yes |
| `y2` | a map: kind?, label?, unit?, min?, max? | no | yes |
| `marks` | a list of maps: at, label | no | yes |
| `bands` | a list of maps: from, to, label, axis? | no | yes |
| `refs` | a list of maps: at, label, across?, axis?, slope? | no | yes |
| `height` | a number | no | no |

Events, under `on:`: `pick` (`$event` is a record: one field of it is read, `$event.id`).

### Graph

Things and what joins them, drawn as a graph a reader can turn, search and filter: each node of a type, each edge with a verdict. `components/Graph`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `label` | words | yes | yes |
| `nodes` | a list of maps: id, label, type, size?, sub?, href? | yes | yes |
| `edges` | a list of maps: from, to, verdict?, label? | yes | yes |
| `types` | a map keyed by name, each a map: label, tone? | no | yes |
| `verdicts` | a map keyed by name, each a map: label, line?, tone? | no | yes |
| `height` | a number | no | no |

Events, under `on:`: `pick` (`$event` is a record: one field of it is read, `$event.id`).

### Notebook

A shelf of entries with one open: its Markdown read from the app's own API, its figures under it, and an address of its own. `components/ReadNotebook`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `label` | words | yes | yes |
| `entries` | a list of maps: name, title?, line?, date?, size?, kind?, figures? (a list of maps: src, alt, caption?) | yes | yes |
| `from` | an address on the app's own API, from "/" | yes | yes |
| `param` | a name | no | no |
| `outside` | a list of names | no | no |

No events.

### ModelDiagram

A model's architecture drawn from its description, the whole model or one block, in the theme's colours at the width there is. `components/ModelDiagram`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `description` | a value of the page's, whole | yes | yes |
| `zoom` | one of model, block | no | yes |
| `small` | true or false | no | no |
| `caption` | words, which may hold a link | no | yes |

No events.

### TimelineBar

What was done in the order it was done: one bar, a part a piece as wide as the time it took, in its kind's tone. `components/TimelineBar`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `label` | words | yes | yes |
| `segments` | a list of maps: kind, seconds, n?, running?, title? | yes | yes |
| `kinds` | a list of maps: id, label, tone | yes | yes |
| `height` | a number | no | no |
| `legend` | true or false | no | no |

No events.

### Legend

The key to kinds that several figures share: each kind's name beside its tone. `components/Charts`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `kinds` | a list of maps: id, label, tone | yes | yes |

No events.

### JobSteps

A job's steps in order, each with its state (done, now, todo, stopped) as fields say it; it follows nothing itself. `components/JobSteps`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `label` | words | yes | yes |
| `steps` | a list of maps: label, state, line? | yes | yes |

No events.

### ProjectCard

How a project is doing: its mark, its state in a word, what runs and how far, what finished last, and the way to its page. `components/ProjectCard`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `name` | words | yes | yes |
| `mark` | an address | no | yes |
| `state` | one of live, warn, fail, quiet | yes | yes |
| `word` | words | no | yes |
| `about` | words, which may hold a link | no | yes |
| `now` | a map: title, n?, of?, line? | no | yes |
| `last` | a map: title, at?, failed? | no | yes |
| `href` | an address | no | yes |
| `children` | the blocks inside it (only TimelineBar) | no |  |

No events.

### StackBars

Counts a step (a day, a year), each bar stacked by kind, with marked steps. `components/Bars`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `days` | a list of maps: t, v (a list of numbers) | yes | yes |
| `series` | a list of words | yes | yes |
| `rest` | words | no | yes |
| `label` | words | yes | yes |
| `max` | a number | no | yes |
| `height` | a number | no | no |
| `marks` | a list of maps: at, label | no | yes |
| `step` | two words, one and many | no | no |

No events.

### BinBars

A count in each of a row of bins (a month, a tenth of magnitude), one or two series, with marked bins. `components/Charts`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `bins` | a list of maps: t, v (a list of numbers) | yes | yes |
| `names` | a list of words | yes | yes |
| `marks` | a list of maps: at, label | no | yes |
| `label` | words | yes | yes |
| `unit` | words | no | yes |

No events.

### PageWindow

Another page shown live in a window with a short head (its title, a kicker, Go there or In its own tab, Leave), its frame asked for only once it is shown or `load` holds. `components/PageWindow`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `src` | an address | yes | yes |
| `title` | words | yes | yes |
| `kicker` | words, which may hold a link | no | yes |
| `load` | true or false | no | yes |
| `kit` | true or false | no | no |
| `fill` | true or false | no | no |

Events, under `on:`: `leave` (carries nothing).

### Sparkline

A run of readings as one small line, with a dashed rule where it should be. `components/Sparkline`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `values` | a list of numbers | yes | yes |
| `label` | words | yes | yes |
| `ideal` | a number | no | yes |
| `idealLabel` | words | no | yes |
| `min` | a number | no | yes |
| `max` | a number | no | yes |

No events.

### Lines

A few series over the same steps as lines, each named where it ends or in a legend, a missing reading a gap. `components/Charts`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `series` | a list of maps: name, values (a list of numbers), dashed? | yes | yes |
| `steps` | a list of words | yes | yes |
| `label` | words | yes | yes |
| `unit` | words | no | yes |
| `min` | a number | no | yes |
| `max` | a number | no | yes |
| `named` | true or false | no | no |

No events.

### Bars

A count a day (or a step) as a row of bars, a day with no reading left empty. `components/Bars`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `days` | a list of maps: t, v, cls?, title? | yes | yes |
| `label` | words | no | yes |
| `said` | words | no | yes |
| `max` | a number | no | yes |
| `height` | a number | no | no |

No events.

### HeatGrid

Counts in a grid of cells, row by row, each as dark as its share of the most. `components/HeatGrid`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `cells` | a list of numbers | yes | yes |
| `cols` | a number | yes | yes |
| `name` | words | yes | yes |
| `max` | a number | no | yes |
| `rowName` | words | no | yes |
| `colName` | words | no | yes |
| `unit` | words | no | yes |

No events.

### Meter

How much of something there is against where it should be: a bar filled to its value, with marked levels. `components/Meter`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `value` | a number | yes | yes |
| `label` | words | yes | yes |
| `min` | a number | no | yes |
| `max` | a number | no | yes |
| `marks` | a list of maps: at, label | no | yes |
| `valueText` | words | no | yes |
| `tone` | one of brand, alert, teal | no | yes |

No events.

### Progress

How far along something is, as a bar from 0 to 100 percent. `components/Meter`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `percent` | a number | yes | yes |
| `label` | words | yes | yes |

No events.

### Press

A press that only changes what the page shows: opens a drawer, shows more, picks a view. `components/Press`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `label` | words | yes | yes |
| `tone` | one of main, solid, quiet | no | yes |
| `pressed` | true or false | no | yes |
| `wide` | true or false | no | no |

Events, under `on:`: `press` (carries nothing, needed).

### Tray

A drawer on a phone and a panel on a desk, drawn while the page's state says so, with a close button. `components/Tray`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `label` | words | no | yes |
| `children` | the blocks inside it | yes |  |

Events, under `on:`: `close` (carries nothing, needed).

### Items

A list of rows a reader taps into, each an Item. `components/Item`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `label` | words | no | yes |
| `children` | the blocks inside it (only Item) | yes |  |

No events.

### Item

One row of Items: a title, a line under it, a value at its end, and a link or a press that gives its id. `components/Item`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `id` | a name | no | yes |
| `title` | words | yes | yes |
| `line` | words, which may hold a link | no | yes |
| `meta` | words | no | yes |
| `tag` | words | no | yes |
| `tone` | one of blue, ochre, teal, grey, deep, tint | no | yes |
| `href` | an address | no | yes |
| `current` | true or false | no | yes |

Events, under `on:`: `press` (`$event` is words).

### Facts

A key-and-value sheet: a name and its value a line, or two values side by side to compare two things. `components/Facts`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `rows` | a list of maps: k, v?, b?, unit?, href? | yes | yes |
| `label` | words | no | yes |
| `a` | words | no | yes |
| `b` | words | no | yes |

No events.

### Cards

A grid of PictureCards, three across on a desk and one under another on a phone. `components/Cards`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `label` | words | no | yes |
| `children` | the blocks inside it (only PictureCard) | yes |  |

No events.

### PictureCard

A card led by a picture: a cover at a fixed shape, a title, a line, and one link for the whole card. `components/PictureCard`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `title` | words | yes | yes |
| `href` | an address | no | yes |
| `picture` | an address | no | yes |
| `alt` | words | no | yes |
| `line` | words, which may hold a link | no | yes |
| `shape` | one of 16/9, 4/3, 3/2, 1/1 | no | no |
| `fit` | one of cover, contain | no | no |
| `none` | words | no | yes |
| `children` | the blocks inside it (only Tag, HealthTag, StatusTag, KindBadge, Mag) | no |  |

No events.

### PillsOne

One choice of many, as the pills' row: it scrolls sideways on a phone where Seg would crowd. `components/PillsOne`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `items` | a list of maps: id, label, n?, title? | yes | yes |
| `value` | a name | yes | yes |
| `label` | words | yes | yes |

Events, under `on:`: `change` (`$event` is words, needed).

### Fetched

When the page's data was read: "Read 3 minutes ago.", the exact time on it. `components/Fetched`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `at` | a name | yes | yes |

No events.

### Tiles

Big tiles to pick one on, each a label and a hint. `components/Tiles`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `options` | a list of maps: value, label, hint? | yes | yes |
| `value` | a name | yes | yes |
| `label` | words | yes | yes |

Events, under `on:`: `pick` (`$event` is words, needed).

### TilesMany

Big tiles to pick several on: a press toggles one in a set. `components/Tiles`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `options` | a list of maps: value, label, hint? | yes | yes |
| `value` | a list of names | yes | yes |
| `label` | words | yes | yes |

Events, under `on:`: `pick` (`$event` is words, needed).

### Panels

Panels the reader arranges, the order and sizes kept for them under a name the page gives. `components/KeptPanels`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `keep` | a name | yes | no |
| `arrange` | true or false | no | yes |
| `tray` | true or false | no | no |
| `cols` | a number | no | no |
| `rows` | a number | no | no |
| `row` | a number | no | no |
| `children` | the blocks inside it (only Panel) | yes |  |

No events.

### Panel

One panel of a Panels: its id, its title, its size to start with, and the blocks it holds. `components/KeptPanels`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `id` | a name | yes | no |
| `title` | words | yes | yes |
| `w` | a number | no | no |
| `h` | a number | no | no |
| `mark` | an address | no | yes |
| `tag` | words | no | yes |
| `tone` | one of blue, ochre, teal, grey, deep, tint | no | yes |
| `children` | the blocks inside it | yes |  |

No events.

### Empty

What a part of a page says when it has nothing to show: a title, a line, a way on. `components/Empty`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `title` | words | yes | yes |
| `line` | words, which may hold a link | no | yes |
| `href` | an address | no | yes |
| `link` | words | no | yes |

No events.

### Note

A callout in a tone (info, warn, alert), told by a glyph and a word, never colour alone. `components/Note`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `tone` | one of info, warn, alert | no | yes |
| `title` | words | no | yes |
| `text` | its words, which may hold a link | yes | yes |

No events.

### Timeline

Things that happened, newest first, one column: a time, a title, a line and a tag. `components/Timeline`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `items` | a list of maps: when, said?, title, line?, tag?, tone? | yes | yes |
| `label` | words | no | yes |

No events.

### HowTo

The numbered steps of a how-to, each a title, its words and a picture where one helps. `components/HowTo`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `steps` | a list of maps: title, text?, picture?, alt? | yes | yes |
| `label` | words | no | yes |

No events.

### Gallery

Pictures as small squares, each opening the picture whole in a drawer, with Previous and Next. `components/Gallery`.

| Prop | It is | Needed | Takes a binding |
|---|---|---|---|
| `pictures` | a list of maps: src, alt, caption? | yes | yes |
| `label` | words | no | yes |
| `shape` | one of 1/1, 4/3, 16/9 | no | no |

No events.
<!-- registry:end -->

## Words

A page file's words are English, the source language, as an app's config is. Each has a key, listed with its
English in `src/gen/words.json`:

| Words | Key |
|---|---|
| a page's title, description and kicker | `app.pages.<path>.title`, `.description`, `.kicker`: the kit's own keys for any page, so the tab's title and the page's `h1` are one key |
| a page's place in the Menu | `app.doors.<door>.pages.<path>.title` and `.hint`, as the kit's Menu has for every page |
| everything else a page says | `pg.<page>.<hash of the English>` |

- An app's `es.json` or `ja.json` translates a page's words by adding the key. A key it lacks shows the English.
- A value's place in words is a slot, `{0}`, `{1}`; a translation may put them in another order. A brace of the
  words' own is doubled, `{{`.
- **`?hl=ja` in an address opens a page in that language, and it stays** for the tab: the next page, a reload, Back.
  It ends when the tab is closed, when an address asks for another, or when the reader picks one in the Menu, which is
  the choice that is kept. A language the app has not got is passed over.
- **A `Facts` value is words too**: `v: side by side` and `v: "{$data.run.frames} frames"` have keys like any other
  words. A number, words that are only a number (`"2019"`) and a value from data are as they are. An app that moves to
  v0.3.333 with such words in a sheet runs `kit gen` and finds them in `kit copy --missing`.
- The words a formatter is given are the page's own and have keys too: `plural`'s two words, a `map`'s values where
  they are words, a `link`'s words.
- `kit copy` counts the page files' words as English: a key of theirs in another language is a translation, one
  that is absent is listed as missing, and a slot the English lacks fails.
- **A hand page's translations carry over**. A page converted from a hand-written one says many of the same words,
  which the app's `es.json` and `ja.json` already translate under the app's own keys. `kit copy --carry` lists, for
  each page-file word a language lacks, the translation of an app key whose English is the same words;
  `kit copy --carry --write` writes them in (two-space JSON). A value's place may have another name: the app's
  "Seeing {what}" and a page file's "Seeing {0}" are the same words, and the Spanish "Ver {what}" is carried as
  "Ver {0}". It never writes over a translation, never carries words that differ in a letter, passes over words two
  app keys translate two ways (and says which), and does not carry plural forms. Words a hand page built from parts
  (`t("parts.seeing", { what: t("knocks.what") })`) are whole sentences in a page file, and are translated anew.

## What a page file cannot carry

- A page file reaches the generated code only as quoted words, numbers, `true` or `false`, and names held to
  letters, digits and `_`. The generated files hold no `eval`, no `Function` and no `import()`.
- A path reads a value's own fields only. `__proto__`, `prototype` and `constructor` are refused as a key (as it
  is after YAML has decoded it), as a path's step and as a pointer's. Words that only say such a word are words.
- A name every object has (`toString`, `valueOf`) is not a source, a state, a prop or an event because of that.
- An address written in a page file must be one in the site or an `http`, `https` or `mailto` one. An address
  from data is checked when the page draws: one that is not safe is no link, only its words. An address with a
  backslash or a control character in it is never safe: a browser reads `/\host` as `//host`, another site.
- A value filled into a link's address is written as one part of it, so it cannot add a parameter or a scheme.
- Prose is always Markdown's safe mode, and a value filled into prose is written so Markdown shows it, wherever in the
  prose it stands: in a link's address it is one part of the address, and in code it is text. Values never become a
  link by standing next to a written dot or "@": `{$item.a}.{$item.b}` is words.
- A feed is a path on the app's own host that the page file wrote whole. No value has a part in it, the page sends
  nothing down it but a keep-alive the page file wrote whole, and a message is only ever drawn as words.
- A widget takes only the props its entry lists. There is no `dangerouslySetInnerHTML`.
- A value that holds itself (a YAML alias to its own anchor), a key written twice in one map, and a page past its
  bounds are faults, each with its line.

## Feeding a widget from an answer

An API's rows have the server's names for things (`slot_id`, `name`, `start_utc`), and a widget has its own (`id`,
`label`, `sub`). A list prop's `each` takes `as:`, which makes each item a row of the widget's, field by field:

```yaml
page:
  path: /dex/:kind/map
  title: "Where the {$param.kind} slots are"
  description: "Every located slot of {$param.kind} on a map, with its months as bars."
data:
  roster: { api: "/api/v1/dex/{$param.kind}", query: { limit: 500 }, label: the slots }
  months: { api: "/api/v1/dex/{$param.kind}/months", label: the months }
state:
  picked: { type: text }
layout:
  - widget: GeoMap
    label: "Every located slot of {$param.kind}"
    center: [-119.8, 39.5]
    zoom: 6
    picked: $state.picked
    points:
      each: $data.roster.slots
      where: $item.mag >= 4
      as:
        id: $item.slot_id
        lon: $item.lon
        lat: $item.lat
        label: $item.name
        sub: "Magnitude {$item.mag|round:1}"
        href: "/dex/{$param.kind}/{$item.slot_id}"
        tone: "{$item.status|map:reviewed=teal,*=ochre}"
    on:
      pick: { set: { picked: $event.id } }
  - widget: BinBars
    label: Slots by month
    names: [slots]
    bins: { each: $data.months, as: { t: $item.month, v: $item.counts } }
```

- Each field of `as` is held to the row's own type, as a prop is: `tone: crimson` is a fault with its line, and
  so is a field the row does not have or a needed one left out.
- **A row without its place is left out.** A point's `lon` and `lat`, and a fix's, must be numbers: a slot the
  answer gives no coordinates for is not drawn at 0, 0. An item that is no row at all (a word in the list) is left
  out too.
- **A missing reading stays missing.** A plot's `y` that is null is a gap in the line, not a 0.
- **Lists inside rows** are made item by item: a plot's `series` each hold their `points`, a track its `fixes`, a
  bar its `v`.
- **An event that carries a record** gives one field of it: a map's, a plot's and a graph's `pick` set a state to
  `$event.id`, and to nothing when the press is on no point.
- **An axis of names**: a plot's `x` takes `ticks`, a list of `{ at, label }`: those names and no others along the
  bottom, each at its number, slanted where they would meet. It is for things in an order that are not numbers (arms,
  sizes, versions): `x: { kind: linear, ticks: $item.ticks }`. A tick with no `at` is left out, and a chart whose data
  has no ticks keeps its numbers, so one `each` can draw both kinds. `y` and `y2` take none.
- **A model's drawing**: It is bound (`description: $data.one.description`), never written out in the page file.
  `zoom` is `model` or `block`, `small: true` a thumbnail in a list, and a description that cannot be drawn says why
  in its place.
- The types these widgets brought to the registry: two numbers (`center: [-119.8, 39.5]`), a number or words, a
  moment (a date as words, or a number), and a map keyed by name (a graph's `types` and `verdicts`).
- **Kinds that figures share**: `kinds` is a list of `{ id, label, tone }`, the tone one of blue, ochre, teal, deep,
  grey and alert. `TimelineBar` draws `segments` (`{ kind, seconds, n, running, title }`, in the order they were done)
  in their kinds' tones; give the same `kinds` to every bar and to one `Legend` above them, and
  `legend: false` on the bars. A segment whose kind is not listed is grey and says its id.
- **A project's card**: `ProjectCard` takes `name`, `mark`, `state` with your own `word` for it, `about`,
  `now` (`{ title, n, of, line }`), `last` (`{ title, at, failed }`) and `href`; it holds a `TimelineBar`, and nothing
  else. With nothing running it says so.
- **A reference line that is not level**: a Plot's `refs` take `slope`, the rise for each 1 across, and `at` is then where
  the line stands when x is 0: `{ at: 0, slope: 1, label: as predicted }` is where y equals x. It is drawn over an
  across axis of numbers (linear or log), and not over time or names.
- **A job's steps**: `JobSteps` draws `steps`, a list of `{ label, state, line }`, the state one of
  `done`, `now`, `todo` and `stopped` (any other is drawn as `todo`). It shows what the data says and follows nothing;
  over a source with `every` it moves as the source does, and a screen reader hears the step it moves to.
- **A mark and a tag in a panel's title**: `mark` (a picture of this site), `tag` and `tone` on a `Panel`. The panel
  is still named by its title's words.
- **A notebook**: `Notebook` takes `entries`, a list of `{ name, title, line, date, size, kind, figures }`, and
  `from`, where the entries are: a path on the app's own host that the page file begins, as an api source's (`from:
  /api/v1/projects/{$param.id}/notebook`). An entry is read when a reader opens it, with a GET of `from`, "/" and its
  `name`, and the answer is its Markdown, as text. The open entry is in the page's address (`?entry=<name>`, another
  key with `param`), so it has a link of its own. The Markdown is held as any from data: its HTML is words, its links
  go to this site or to a host `outside` lists, its pictures come from this site. `kind` is `measured`, `inferred` or
  `model`; any other is not said. The page table lists the shelf under `may`, as `<from>/*`.
- **A map's areas**: `areas` is a list of `{ id, label, sub, rings, tone }`: a county, a warning, what a camera sees.
  `rings` is a list of rings, each a list of `[lon, lat]`, the first the edge and any other a hole in it (GeoJSON's
  `coordinates` of a Polygon, as they are). A press inside one says its `label` and `sub` and carries its id. One with
  no ring is left out, and `fit: true` opens on the areas where the map has nothing else to open on.
- Every widget's `className` is not sayable in a page file; `fmt` functions are not either.

**One thing's own page** (a slot's pin, its counts, its track). A slot is one record, not a list, so its pin is a row
written in the page file:

```yaml
page:
  path: /dex/:kind/:id
  title: "Slot {$param.id}"
  description: "One slot of {$param.kind}."
data:
  slot: { api: "/api/v1/dex/{$param.kind}/{$param.id}", pointer: /summary, label: the slot }
layout:
  - prose: "**{$data.slot.name}**"
  - widget: GeoMap
    label: "Where {$data.slot.name} is"
    fit: true
    points:
      - { id: "{$param.id}", lon: $data.slot.lon, lat: $data.slot.lat, label: "{$data.slot.name}" }
  - widget: StackBars
    label: Observations by metric
    series: [observations]
    days: { each: $data.slot.n_by_metric, entries: true, as: { t: $item.key, v: [$item.value] } }
  - widget: GeoMap
    label: Its track
    fit: true
    lines:
      - id: track
        label: The track
        fixes: { each: $data.slot.track, as: { lon: $item.1, lat: $item.0, v: $item.2 } }
```

- **A written row is shaped as a row from data is.** A slot the API gives no `lon` and `lat` for has no pin; it
  is not drawn at 0, 0. A row with no `id` is left out too (a point's, a track's, a node's, and an edge with no
  `from` or `to`).
- **Where a map opens.** `fit: true` opens it on what it shows: centred on its points, tracks and many, as close as
  shows them all. One place alone opens on the region about it, about 550 km each way (it opened at forty times the
  whole Earth, with no place name near to say where). Several never open closer than a town. From 50 places on, the
  farthest 2 in 100 do not set the zoom: they are on the map, a zoom out away. `center:` takes two numbers, each
  written or a value of the page's (`center: [$data.slot.lon, $data.slot.lat]`); a value that is no number leaves the
  map its own centre. A `center` given beside `fit` wins.
- **Separate places or a track is the page's to say.** `points` and `many` are places, each a pin of its own;
  `lines` is tracks, each drawn through its `fixes` in order. Rows with a place each have the same shape whichever
  they are (five tsunami runups, a storm's path), so the page file chooses the prop, not the data.
- **Which values are no place is the page's to say too.** A row with no `lon` or `lat` is left out. Where a
  source writes a missing place as 0, 0, the each's `where` leaves those out:
  `where: "$item.lat != 0 or $item.lon != 0"`.
- **A map with nothing to show says so** under it ("Nothing here has a place to show on the map."), where it was
  a bare globe. A page that would rather draw no map puts it in a `when`.
- **What the map says of itself** to a screen reader counts its points (one as "one point") and its tracks with
  their fixes; a track was said as "0 points".
- **A map of counts as rows.** `entries: true` on an `each` reads a map as rows, one an entry: `$item.key` and
  `$item.value`, in the map's own order.
- **A row that is a list** is read by its places: `$item.0`, `$item.1`.
- **Lists inside a source read as a map.** One that is there and is no list is a failure in the kit's line. A
  widget or an `each` at the layout's first level whose own lists hold no row is not drawn (a table, and an `each`
  with `empty:`, say their own words instead). Where the page reads nothing but lists of the source and none
  holds a row, the line says "Nothing to show: the slot held no rows."; with a fact drawn beside them it says
  nothing, and the page shows what it has.

## A live roster page

A whole page file for a roster the server pages, and one file for every kind. It is an app's roster: the API answers
`{ total, offset, limit, slots: [...] }` for a kind, takes the order as `sort` and a separate `desc`, and the list of
kinds says each kind's name and which keys it sorts by. The API has no search on a roster, so the page has no filter.

```yaml
page:
  path: /dex/:kind
  title: "The {$param.kind} roster"
  description: "Every slot of the kind {$param.kind}, a page at a time, from the live API."
  kicker: the dex
  head:
    title: "{$data.name}"
    description: "Every {$data.kind.display_name} slot, {$data.kind.n_slots|number} of them, a page at a time."
    index: not $data.hold
  lede: "{$data.kind.holds}"
  found: $data.kind or $data.hold
  samples: [/dex/eq]

data:
  # every kind; this page's own is picked from it: its name, how many slots, the keys the server sorts by
  kinds: { api: /api/v1/dex/kinds, label: the kinds }
  kind: { from: $data.kinds, where: $item.kind == $param.kind }
  # the kinds held back, each with why: they are in no list of kinds
  holds: { api: /api/v1/dex/holds, label: the kinds held back }
  hold: { from: $data.holds, where: $item.kind == $param.kind }
  # the page's name: the kind's, or for a kind held back, which has none, its own words
  name: { first: [$data.kind.display_name, "{$data.hold.kind}, held back"] }
  # what each kind of row holds beyond the fields every slot has: a module of the app's, keyed by kind
  byKind: { static: columns, export: BY_KIND }
  columns: { from: $data.byKind, key: $param.kind }
  # this kind's slots, 50 a page: limit, offset, sort and desc are the source's to write
  roster:
    api: "/api/v1/dex/{$param.kind}"
    label: the roster
    when: $data.kind and not $data.hold
    paged: { per: 50, page: $state.page, sort: $state.sort, as: offset, order: desc, sortable: $data.kind.sortable }
    rows: /slots
    total: /total

state:
  page: { type: number, default: 1 }
  sort: { type: text, default: "-start_utc" }

layout:
  - when: $data.hold
    do:
      - prose: "This kind is held back. {$data.hold.reason}"
  - widget: Stats
    children:
      - { widget: Stat, k: Slots, v: "{$data.kind.n_slots|number}" }
      - { widget: Stat, k: Located, v: "{$data.kind.n_located|number}" }
  - panel:
      - widget: Table
        rows: $data.roster
        key: slot_id
        unit: [slot, slots]
        cols:
          - { head: Slot, field: name, or: slot_id, link: "/dex/{$param.kind}/{$item.slot_id}", lead: true }
          - { head: Started, field: start_utc, format: date }
          - { head: Place, field: place, when: "$param.kind == 'eq'" }
          - from: $data.columns
          - { head: Observations, field: n_obs, format: number, num: true }
```

`src/data/columns.ts` is plain data, a list of columns for each kind that has more to show:

```ts
export const BY_KIND = {
  eq: [{ head: "Magnitude", field: "magnitude", format: "round:1", num: true }, { head: "Depth, km", field: "depth_km", format: "round:0", num: true }],
  regulated_facility: [{ head: "City", field: "city_name" }, { head: "State", field: "state_code" }],
};
```

What a reader gets from it, with nothing more written:

- The table shows 50 slots, with **Previous**, **Page 7 of 445**, **Next** and the total under it. A press puts
  `?page=7` in the address, so a reload, a shared link and the Back button all land on the same page.
- **The order is sent the server's way.** `order: desc` asks `sort=start_utc&desc=true`, and `desc=false` for low
  to high, said every time. Left out, the order goes as the kit's own signed key (`sort=-start_utc`). In the page's
  address it is always the signed key (`?sort=-name`).
- **Only what the server sorts by.** `sortable:` on the source is the list of keys from data, here the kind's own.
  A column whose key is in it has a head that sorts, whatever the column says; an order by any other key, typed
  into the address, is not sent, and no head shows it. So a head's arrow is what the server did.
- **The roster is asked once.** Its address waits for the kinds, which carry its sortable keys, and both lines of
  the kit's stand above the table while they are read.
- **One file, every kind.** A column with `when:` is there while something of the page is so (a parameter, a
  state, the page's data; never a row). `- from:` takes columns from data: a list of `{ head, field, format, num,
  sort, lead, wrap }`, where `field` is a name (or names with dots between) and `format` is one of `date`, `time`,
  `number`, `bytes` or `round:N`. A head from data is shown as the data has it. What is not a column is left out.
- **A held kind and an unknown one ask for no roster.** The roster's `when` keeps it from being asked for a kind
  that is held back or that the kinds do not name. The API lists the kinds it holds back apart from its kinds
  (`/api/v1/dex/holds`, each with its reason), so the page reads both, and `found` is so for either. The held kind
  is its own page with its words, with `noindex` (`head.index`). The kinds have no name for it, so its h1 and tab
  are the page's own words for it (`name`, a `first:` source: "aircraft, held back"); the unknown one is Not here.
- **A link with a value missing is words**. A row with no `slot_id` shows its name unlinked; it linked to an address
  with nothing after the slash.
- **A slot with no name shows its id.** `or:` on a column is the field shown where the column's own is empty (one
  name, or a list in order); the link's words were its address.
- **A press on a head is a step of Back.** Back from a sorted list is the list as it was, not the page before it.
- **Columns from data** may arrive as a list or as a map keyed by field; one on a field a written column already
  shows gives way to the written one.
- **The tab says the kind's name**, "Earthquake", once the kinds are here, and `/dex/nope` is the app's Not here
  page, not for a search engine (`head`, `found`, above). `kit check` opens `/dex/eq`.
- **A slot's name** is a source that is the first of several (`first:`), below.
- **A source made from another's data** is `from:` with `where:` (the first item of a list that matches) or `key:`
  (the entry of a map under a name). A block that reads it waits for the read it rests on. With `all: true` `where:`
  gives every item that matches, as a list in the list's own order: `count($data.big)` is how many rows match, and
  none is an empty list, which counts as 0.
- While the next page is on its way this page's rows stay, the table says it is busy, and the kit's line says
  "Reading the roster".
- The table says neither `page`, `sort` nor `per`, and has no `on:` for them: they are the source's.

A table can also take `sortable:` itself, a list read from the rows' own answer once it is here
(`sortable: $data.roster.sortable`); the source's `sortable:` is the one to use where the keys come from somewhere
else, since it holds the address too.

## Out of v0

`mesh` data, a feed the page writes to, a feed on another host, writes, async presses, modals, a feed whose messages are members' own, cells beyond the kinds above, the admin frame, a `mount(el, ctx)` module and boot-line injection, and
a grammar of its own.

## The proof

The example app has three pages written both ways: as page files and by hand.

| Test | Holds |
|---|---|
| `test/pagelang-doc.test.ts` | every example in this file compiles, and the props reference is the registry's |
| `test/primer.test.ts` | the primer (`docs/app-language-primer.md`): its widget table is the registry's, its formatters and limits the compiler's, its gap note names components not in the registry, its examples compile |
| `test/registry.test.ts` | every entry against its widget's TypeScript props |
| `test/pagerun.test.ts`, `test/pagerun-qa4.test.ts` | the runtime: paths, expressions, formatters, links, addresses, slots, state and the address, a parameter page's head |
| `test/k269.test.ts` | a value in a prose link's address and in code; a parameter page's head with nothing wired; a page file over the app's own pages |
| `test/k270.test.ts` | an api source: what may be written, its address, one read and what comes of it, what the compiler writes, the read declared; a paged source and its table |
| `test/k283.test.ts` | the one rule for an address a value has a part in: what is refused when a page file is read (a table's link, an address prop, prose), what is held when the page is drawn (an address prop, a row's address, the `link` formatter), Markdown from data, the `outside` formatter |
| `test/k282.test.ts` | a day that is not in the calendar; `band` and the Mag badge; the records inside a record, a Fold, a Code block and `json`; the app's own form for a tab |
| `test/k281.test.ts` | an outside link: what hosts a page file may list, every value the kit refuses to link (other schemes, a host that is not exactly a listed one, a user part, a port, mixed case, look-alike letters, punycode, blanks and backslashes), and how the link is drawn |
| `test/k280.test.ts` | a head that does not wait on a source that is off; a sample address with a colon; `max()`, `min()` and `days()`; `thin`; a pick from a made list; a track with no fix to draw |
| `test/k279.test.ts` | a map fitted to one place, to a tight few, to many with a few far away; what a map says of itself; `not` carried inward; words in arithmetic; the line of an address that cannot be asked |
| `test/k278.test.ts` | a record's fields as rows (a form per key, a rule on a value, zero counts, the rest by what each value is), one series per numeric field with a missing reading kept, `auto`, a link with a value missing, off against waiting |
| `test/k277.test.ts` | what a page declares it may ask (`may`) and the data step's rule for it; the first of several that says something; rows by the names of their columns; `first()`; the tab's own form; words with a value missing |
| `test/k276.test.ts` | arithmetic (its order, its sign, numbers only, nothing where a number is missing), every match of a source made from another, a value of another source's data in an address |
| `test/k275.test.ts` | a source's own condition, the two states in which nothing is asked, noindex from data, a column's fallback field, columns from a map |
| `test/k274.test.ts` | a written row shaped as rows from data; a map's centre from values and a map fitted to its points; lists inside a map; a row with no id; rows that are lists, a map's entries |
| `test/k273.test.ts` | a parameter page's own head, Not here for an id nothing has or a 404, sample addresses and their reads |
| `test/k272.test.ts` | how a paged source sends its order and which order is sent; a source made from another's data; columns by a condition and from data |
| `test/k324.test.ts` | the first display batch: each of the seven from a page file, a page in a window (its address held, empty when it is none, Leave, the frame asked for only when shown), what a page file cannot say of them, an app with no page files untouched |
| `test/k325.test.ts` | the tap-to-open batch: each of the eleven from a page file, an Item's press giving its id, a Tray's close and name needed, what the components draw (rows that open, a missing fact empty, two values a table, a toggle heard as one, the tiles' two shapes), what a page file cannot say of them, an app with no page files untouched |
| `test/k326.test.ts` | panels the reader arranges: Panels to KeptPanels, a keep written whole and one Panels' in the app, panels written out with an id each, the kept layout fitted to the panels there are, a stored value that is no layout refused |
| `test/k327.test.ts` | the shapes that had no widget: Empty, Note, Timeline, HowTo and Gallery from a page file; what each draws (a way on only with words, a tone in a word and a glyph, newest first with the undated last, numbered steps, squares named and a picture with no address left out); every hover guarded and nothing moving |
| `test/k333.test.ts` | the reader's language: `lang:` on a source, `$lang`, the fall to English and its line, a language that stays for the visit; a sheet's values as words; heading addresses; `<br>` in a cell; an address the server answers |
| `test/k271.test.ts` | the five widgets' entries and types, `as`, a record event, rows shaped for a widget; an answer held to what the page reads it as |
