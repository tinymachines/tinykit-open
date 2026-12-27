// The shapes of content a page shows (kit pick): a small closed list, the words an agent looks a widget up by. Each
// shape is one kind of content, said as a reader would see it, and the widget index (src/registry/pick.ts) ranks the
// registry's widgets for each. test/pick.test.ts holds the two together: no entry names a shape that is not here, and
// no shape here lacks a widget. A new shape is a line here and a rank in the index, in the same commit.
//
// `which`, where two or more widgets could do, is the line the primer's "which one" section gives for the shape
// (docs/app-language-primer.md is written from this file and the index, and its test holds it to them).

export interface Shape {
  /** what kit pick is asked for: lower case, words joined by hyphens */
  id: string;
  /** the shape as a reader would see it, in a few words */
  says: string;
  /** how to choose among the widgets for it, where more than one could do: the primer's which-one line */
  which?: string;
}

export const SHAPES: readonly Shape[] = [
  { id: "tap-list", says: "a list a reader taps into",
    which: "`Items` of `Item`: a title, a line and a value a row, each row a press that opens a `Tray` or a link to its own page. A `Table` when the rows are compared by their fields. `Cards` when each row has a picture and a page of its own." },
  { id: "rows", says: "records to sort, page or compare by their fields",
    which: "`Table`: four cell kinds, paging by the page or the server, the order kept in the address; a card a row on a phone. Not for one thing's facts (that is `Facts`)." },
  { id: "long-list", says: "a long list shown a part at a time",
    which: "`Table` pages itself (`per:`), or the server does. `Paging` (Show more, All) is the line under an `each` with a `limit`." },
  { id: "headline-numbers", says: "a few headline numbers",
    which: "`Stats` holding a `Stat` each: up to six, a name, the number, its unit (`k` and `v`, not label and value). A `Sparkline` beside a number when its run of readings matters." },
  { id: "key-values", says: "a key-and-value sheet: one thing's facts",
    which: "`Facts`: a name and its value a line. Not a two-column `Table` (it turns into cards on a phone) and not `Stat` (one big number)." },
  { id: "compare-two", says: "two things side by side",
    which: "`Facts` with `a` and `b`: a second value column. A `Table` when there are more than two things." },
  { id: "events", says: "things that happened, in time order",
    which: "`Timeline` to read down, newest first (it sorts by `when`). A `Table` to sort, page or compare them by their fields. `Items` when each event opens more." },
  { id: "series", says: "readings over time or over steps",
    which: "`Plot` takes rows (a series per field, against time or a value; names along the bottom with `x: { kind: linear, ticks }`). `Lines` when each series is a list over shared steps already: a page file cannot turn rows into series. `Sparkline` for one small run beside a number." },
  { id: "counts-by-kind", says: "counts by category",
    which: "`HBars`: a few named numbers, the longest first, up to about twelve. A `Table` past that, sorted by the count." },
  { id: "counts-per-step", says: "a count each day, bin or step",
    which: "`Bars` for one count a day. `BinBars` for counts per bin, one or two series. `StackBars` when each step is stacked by kind; like `Lines` it takes lists already, and a page file cannot turn rows into series." },
  { id: "grid", says: "counts in a grid of cells" },
  { id: "level", says: "a level, or how far along",
    which: "`Meter` for a level against marked levels (a river, a battery). `Progress` for how far along, 0 to 100 percent." },
  { id: "choose-one", says: "a choice of one",
    which: "`Seg` for one of a few short choices (four or fewer). `PillsOne` for more than four, or with counts (it scrolls sideways on a phone). `Tiles` for big choices with a hint each. The kit's Window (not in the registry) is Seg with the choice in the address, which page state already does." },
  { id: "choose-many", says: "a choice of several",
    which: "`Pills` for several of many with counts and an All, to filter. `TilesMany` for big choices with a hint each." },
  { id: "text-filter", says: "a text filter over a list" },
  { id: "label", says: "a label beside a thing",
    which: "A word in a tone, `Tag`. Measured, model or wild, `StatusTag`. An event's kind with its glyph, `KindBadge`. A magnitude by its band, `Mag`." },
  { id: "health", says: "whether something works",
    which: "`HealthTag`: live, warn, fail or quiet, by glyph and word. A `Tag` only for a word the four do not say." },
  { id: "pictures", says: "pictures to look at",
    which: "`Gallery` when the pictures are the thing, opened whole on a tap. `Cards` of `PictureCard` when each picture leads to a page of its own." },
  { id: "cards", says: "cards, each a picture leading to a page",
    which: "`Cards` holding a `PictureCard` each: three across on a desk, one under another on a phone." },
  { id: "map", says: "places on a map",
    which: "`GeoMap`: a pin or a handful (`points`), tens of thousands as density (`many`), tracks (`lines`), outlines filled in a tone (`areas`). The kit's WorldMap and StreetMap are not in the registry; StreetMap is for streets." },
  { id: "graph", says: "things and what joins them",
    which: "`Graph`: on a phone it wants fewer than about 60 nodes." },
  { id: "model", says: "a model's architecture, drawn from its description" },
  { id: "work", says: "work done over time, in order and by kind",
    which: "`TimelineBar`: one bar, a part for each piece as wide as the time it took. `Legend` once above several, with the same `kinds`." },
  { id: "job", says: "the steps of a job and which it is on",
    which: "`JobSteps`. `Progress` for a job with a number and no steps." },
  { id: "project", says: "how a project is doing",
    which: "`ProjectCard`, with a `TimelineBar` in it where there is one. A bare `HealthTag` for the state alone." },
  { id: "notebook", says: "entries to read, one open at a time",
    which: "`Notebook` where each entry is Markdown the app's API sends when it is opened. `Items` where each is a page of its own." },
  { id: "long-text", says: "long text",
    which: "`prose` (a layout block) for words written in the page file. `Markdown` for words that come from data. A prose blockquote (`> words`) for a quotation." },
  { id: "code", says: "words set as they are written",
    which: "`Code`, with the `json` formatter for a value; `prose` for words around it." },
  { id: "how-to", says: "the steps of a how-to",
    which: "`HowTo` for steps to read and follow, each a title, words and a picture. A prose numbered list for a few short steps with no titles or pictures. The kit's Steps (not in the registry) is a sheet that takes answers a step at a time." },
  { id: "notice", says: "a notice set apart",
    which: "`Note` when its tone matters (info, warn, alert). `Band` is a feature's block in a story's own colours, not a warning." },
  { id: "nothing", says: "nothing to show",
    which: "`Empty` when the data has nothing (a quiet week), with a way on, under a `when` that counts the list. An each's `empty:` words when a filter narrowed the list to nothing. The kit's Waiting (not in the registry) when a read failed or is on its way; a page file gets that for its api sources by itself." },
  { id: "more-about", says: "more about a thing, a tap away",
    which: "A `Tray` opened by an `Item`'s or a `Press`'s press, drawn under a `when` or an `each` and closed by its button, Escape or the dim: the reader stays on the page, and only a Tray suits a phone for a few facts. A `PageWindow` for a whole page in a window: in a `Fold` it waits for the tap; under a `when` a choice opens it and Leave closes it. A `Fold` for a part of this page that opens in place. The kit's PosterFrame (not in the registry) is for a heavy page, a game, that stays a poster until pressed." },
  { id: "desk", says: "a desk the reader arranges",
    which: "`Panels` holding a `Panel` each, the order and sizes kept for the reader under `keep`, not as page state; only where the reader should arrange; a fixed layout is `split`, `row` or sections." },
  { id: "section", says: "a part of the page set apart",
    which: "`Band` for a block in a story's own colours. `Fold` for a part the reader opens. A `section` or a `panel` (layout blocks) for a plain part." },
  { id: "page-head", says: "a front page's first words",
    which: "`Hero` on a front page only: it takes half a phone's screen." },
  { id: "sources", says: "where the numbers come from, and when they were read",
    which: "`Provenance` for a page's sources, licence and snapshot. `SourceChip` beside one number. `Fetched` for when the data was read." },
];

/** what a field of a widget's data holds, as kit pick --fields names it: the data's own field names do not matter,
 *  only what each holds */
export const FIELD_KINDS = {
  id: "a name that picks the item",
  title: "words that name the item",
  text: "more words: a line, a note, a body",
  number: "one number",
  numbers: "a run of numbers",
  time: "a moment: a date or a time",
  picture: "a picture's address",
  link: "an address to go to",
  tone: "a kind or a state, drawn in its colour",
  place: "a longitude and a latitude",
  ends: "the two things an edge joins",
} as const;
export type FieldKind = keyof typeof FIELD_KINDS;

/** how much of a phone's screen a widget takes */
export const FOOTPRINTS = {
  compact: "a line or two",
  half: "about half a phone's screen",
  whole: "a phone's whole screen, or more",
} as const;
export type Footprint = keyof typeof FOOTPRINTS;
