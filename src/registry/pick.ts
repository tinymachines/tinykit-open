// The widget index (kit pick): what each widget of the registry is for, so an agent gets the best widget for what a
// page shows by looking it up, not by taste. One entry a registry widget says:
//   fits       the shapes it shows (src/registry/shapes.ts), each with its rank among the widgets for that shape: 1 is
//              the one to pick when nothing else is known; the ranks of a shape run 1, 2, 3 with no two the same
//   data       its data contract: the fields it needs, each by where it sits in the widget's props ("rows[].k": the `k`
//              of each row of `rows`) and what it holds (a field kind; "!" after it: needed; "a|b": either). `holds`:
//              it holds a child widget a row (Stats a Stat each), whose own data is the row's. `shows`: the kinds a
//              column of it may hold, for a widget whose fields are the page's own (Table)
//   footprint  how much of a phone's screen it takes
//   most       how many it shows before it crowds a phone, `least` how many before it pays, `of` what is counted
//   when       when to pick it, in a line
// test/pick.test.ts holds it to the registry (an entry each, none more, each field a prop the widget really has) and to
// the shapes. bin/pick.ts reads it for `kit pick` and for kit check's note; the primer's table and which-one lines are
// written from it. Nothing an app runs imports it.
import type { FieldKind, Footprint } from "./shapes";

/** a field kind, needed ("title!"), or one of two ("text|number") */
export type FieldSpec = FieldKind | `${FieldKind}!` | `${FieldKind}|${FieldKind}` | `${FieldKind}|${FieldKind}!` | `${FieldKind}|${FieldKind}|${FieldKind}` | `${FieldKind}|${FieldKind}|${FieldKind}!`;

export interface PickEntry {
  fits: readonly (readonly [shape: string, rank: number])[];
  data: { fields?: Readonly<Record<string, FieldSpec>>; holds?: string; shows?: readonly FieldKind[] };
  footprint: Footprint;
  most?: number;
  least?: number;
  /** what most and least count: "choices", "rows" */
  of?: string;
  when: string;
}

export const PICKS: Readonly<Record<string, PickEntry>> = {
  Stat: { fits: [["headline-numbers", 2]], data: { fields: { k: "title!", v: "number|text!", unit: "text", note: "text" } }, footprint: "compact", most: 1, of: "numbers",
    when: "One measured number with its name and unit; several go in a Stats." },
  Stats: { fits: [["headline-numbers", 1]], data: { holds: "Stat" }, footprint: "half", most: 6, of: "numbers",
    when: "A few headline numbers in a row that wraps, up to six, each a Stat." },
  Tag: { fits: [["label", 1], ["health", 2]], data: { fields: { text: "title!", tone: "tone" } }, footprint: "compact",
    when: "A word in one of the kit's six tones, beside a thing." },
  HealthTag: { fits: [["health", 1]], data: { fields: { state: "tone!", text: "title" } }, footprint: "compact",
    when: "Whether something works: live, warn, fail or quiet, said by a glyph and a word." },
  StatusTag: { fits: [["label", 2]], data: { fields: { kind: "tone!" } }, footprint: "compact",
    when: "Whether a number is measured, a model's or wild." },
  Table: { fits: [["rows", 1], ["long-list", 1], ["key-values", 2], ["compare-two", 2], ["events", 2], ["counts-by-kind", 2], ["tap-list", 3]],
    data: { shows: ["title", "text", "number", "time", "link", "tone"] }, footprint: "whole", of: "rows",
    when: "Records compared by their fields: sorted, paged by the page or the server, a card a row on a phone. A cell may say words where its value is empty (none), join fields in words (text) or work out a value from the row (value), sorted by what it works out (v0.3.331)." },
  Paging: { fits: [["long-list", 2]], data: { fields: { shown: "number!" } }, footprint: "compact", least: 20, of: "items",
    when: "The line under an each with a limit: how many of how many, Show more and All." },
  Pills: { fits: [["choose-many", 1]], data: { fields: { "items[].id": "id!", "items[].label": "title!", "items[].n": "number!" } }, footprint: "compact", least: 2, most: 12, of: "choices",
    when: "Several of many as toggles with counts and an All: a filter over a list." },
  Seg: { fits: [["choose-one", 1]], data: { fields: { "options[].id": "id!", "options[].label": "title!" } }, footprint: "compact", least: 2, most: 4, of: "choices",
    when: "One of a few short choices, four or fewer, as a row of buttons." },
  HBars: { fits: [["counts-by-kind", 1]], data: { fields: { "rows[].label": "title!", "rows[].value": "number!", "rows[].note": "text" } }, footprint: "half", most: 12, of: "bars",
    when: "A few named numbers as bars across, the longest first." },
  Markdown: { fits: [["long-text", 1]], data: { fields: { md: "text!" } }, footprint: "whole",
    when: "Words from data drawn as the kit's safe Markdown; words the page file writes itself are prose." },
  Band: { fits: [["section", 1], ["notice", 2]], data: { fields: { accent: "tone!", href: "link" } }, footprint: "half",
    when: "A block in one of the app's accents, for a feature of a story; not a warning." },
  Hero: { fits: [["page-head", 1]], data: { fields: { mark: "picture" } }, footprint: "half", most: 1, of: "on a page",
    when: "The app's mark beside a front page's first words; it takes half a phone's screen, so front pages only." },
  KindBadge: { fits: [["label", 3]], data: { fields: { kind: "tone!", severity: "number", time: "time" } }, footprint: "compact",
    when: "One of the app's kinds of event: its glyph in its colour, and its name." },
  Mag: { fits: [["label", 4]], data: { fields: { value: "number!", band: "tone!" } }, footprint: "compact",
    when: "A magnitude as a badge that grows with its band, the band said in words." },
  Fold: { fits: [["section", 2], ["more-about", 3]], data: { fields: { label: "title!" } }, footprint: "compact",
    when: "A part of the page the reader opens in place, its name on a line." },
  Code: { fits: [["code", 1]], data: { fields: { text: "text!" } }, footprint: "half",
    when: "Words set as they are written, in the code face: a command, a value as JSON." },
  SourceChip: { fits: [["sources", 2]], data: { fields: { source: "title!", licence: "text", href: "link", at: "time" } }, footprint: "compact",
    when: "A number's source, right beside the number." },
  Provenance: { fits: [["sources", 1]], data: { fields: { sources: "title!", licence: "text", "snapshot.date": "time", "span.start": "time", "span.end": "time", note: "text" } }, footprint: "half",
    when: "Where a page's numbers come from: who measured them, the licence, the snapshot." },
  Filter: { fits: [["text-filter", 1]], data: { fields: { value: "text!" } }, footprint: "compact", least: 10, of: "items in the list",
    when: "A text field that narrows a list the page holds; worth it from about ten items." },
  GeoMap: { fits: [["map", 1]], data: { fields: { "points[].id": "id!", "points[].lon": "place!", "points[].lat": "place!", "points[].label": "title!", "points[].sub": "text", "points[].href": "link", "points[].tone": "tone" } }, footprint: "whole",
    when: "Places on a map that turns and zooms: a pin or a handful as points, tens of thousands as many, tracks as lines." },
  Plot: { fits: [["series", 1]], data: { fields: { "series[].name": "title!", "series[].points[].x": "time|number!", "series[].points[].y": "number!", "series[].points[].label": "text", "series[].points[].href": "link" } }, footprint: "half",
    when: "Readings against time or a value, from rows: lines or dots, with marked moments and reference lines." },
  Graph: { fits: [["graph", 1]], data: { fields: { "nodes[].id": "id!", "nodes[].label": "title!", "nodes[].type": "tone!", "nodes[].sub": "text", "nodes[].href": "link", "edges[].from": "ends!", "edges[].to": "ends!" } }, footprint: "whole", most: 60, of: "nodes on a phone",
    when: "Things and what joins them, as a graph the reader turns, searches and filters." },
  ModelDiagram: { fits: [["model", 1]], data: { fields: { description: "text!", caption: "text" } }, footprint: "whole",
    when: "A model's layers drawn from the description an API sends, in the page and in the theme's colours; small in a list." },
  TimelineBar: { fits: [["work", 1]], data: { fields: { "segments[].kind": "tone!", "segments[].seconds": "number!", "segments[].n": "number", "segments[].title": "text", "kinds[].id": "id!", "kinds[].label": "title!", "kinds[].tone": "tone!" } }, footprint: "half",
    when: "Pieces of work in the order they were done, each as wide as the time it took, coloured by kind; a running one is striped." },
  Legend: { fits: [["work", 2]], data: { fields: { "kinds[].id": "id!", "kinds[].label": "title!", "kinds[].tone": "tone!" } }, footprint: "compact",
    when: "One key above several figures that share their kinds." },
  JobSteps: { fits: [["job", 1]], data: { fields: { "steps[].label": "title!", "steps[].state": "tone!", "steps[].line": "text" } }, footprint: "half", least: 2, most: 10, of: "steps",
    when: "A job with named steps, where the data says which are done and which it is on. Not a sheet the reader fills in." },
  ProjectCard: { fits: [["project", 1]], data: { fields: { name: "title!", state: "tone!", about: "text", "now.title": "text", "last.title": "text", href: "link" } }, footprint: "half",
    when: "One project or app at a glance: its state, what runs and how far, what finished last, and its page." },
  Notebook: { fits: [["notebook", 1]], data: { fields: { "entries[].name": "id!", "entries[].title": "title", "entries[].line": "text", "entries[].date": "time", "entries[].kind": "text", "entries[].figures[].src": "picture!", "entries[].figures[].alt": "text!" } }, footprint: "whole",
    when: "A shelf of notes or documents, one open at a time, each read from the app's API when it is opened, with a link of its own." },
  StackBars: { fits: [["counts-per-step", 3]], data: { fields: { "days[].t": "time!", "days[].v": "numbers!", series: "title!" } }, footprint: "half", most: 8, of: "kinds in a stack",
    when: "Counts a step, each bar stacked by kind; the series are lists already, not rows." },
  BinBars: { fits: [["counts-per-step", 2]], data: { fields: { "bins[].t": "title!", "bins[].v": "numbers!", names: "title!" } }, footprint: "half", most: 2, of: "series",
    when: "A count in each of a row of bins (a month, a tenth of magnitude), one or two series." },
  PageWindow: { fits: [["more-about", 2]], data: { fields: { src: "link!", title: "title!" } }, footprint: "whole",
    when: "Another whole page, live in a window, asked for only once it is shown." },
  Sparkline: { fits: [["series", 3], ["headline-numbers", 3]], data: { fields: { values: "numbers!", ideal: "number" } }, footprint: "compact", most: 1, of: "runs",
    when: "One small run of readings beside a number, with a dashed rule where it should be." },
  Lines: { fits: [["series", 2]], data: { fields: { "series[].name": "title!", "series[].values": "numbers!", steps: "title!" } }, footprint: "half", most: 6, of: "series",
    when: "A few series over the same steps, each a list already; a missing reading is a gap." },
  Bars: { fits: [["counts-per-step", 1]], data: { fields: { "days[].t": "time!", "days[].v": "number!", "days[].title": "text" } }, footprint: "half",
    when: "A count a day (or a step) as a row of bars, a day with no reading left empty." },
  HeatGrid: { fits: [["grid", 1]], data: { fields: { cells: "numbers!", cols: "number!" } }, footprint: "half",
    when: "Counts in a grid of cells, row by row, each as dark as its share of the most." },
  Meter: { fits: [["level", 1]], data: { fields: { value: "number!", "marks[].at": "number", "marks[].label": "title" } }, footprint: "compact",
    when: "How much there is against where it should be: a bar filled to its value, with marked levels." },
  Progress: { fits: [["level", 2]], data: { fields: { percent: "number!" } }, footprint: "compact",
    when: "How far along something is, 0 to 100 percent." },
  Press: { fits: [["more-about", 4]], data: { fields: { label: "title!" } }, footprint: "compact",
    when: "A press that only changes what the page shows: opens a Tray, shows more, picks a view." },
  Tray: { fits: [["more-about", 1]], data: {}, footprint: "whole",
    when: "More about a thing in a drawer on a phone and a panel on a desk; the reader stays on the page." },
  Items: { fits: [["tap-list", 1], ["events", 3]], data: { holds: "Item" }, footprint: "whole", most: 50, of: "rows",
    when: "A list a reader taps into: each Item opens a Tray or goes to its page; past about fifty, a Table." },
  Item: { fits: [["tap-list", 2]], data: { fields: { id: "id", title: "title!", line: "text", meta: "number|text", tag: "text", tone: "tone", href: "link" } }, footprint: "compact",
    when: "One row of Items: a title, a line, a value at its end, a press or a link." },
  Facts: { fits: [["key-values", 1], ["compare-two", 1]], data: { fields: { "rows[].k": "title!", "rows[].v": "text|number|time", "rows[].b": "text|number|time", "rows[].unit": "text", "rows[].href": "link" } }, footprint: "half", most: 20, of: "rows",
    when: "One thing's facts, a name and its value a line; a second value column compares two. A moment is a value too, written with ago or local (v0.3.330)." },
  Cards: { fits: [["cards", 1], ["pictures", 2], ["tap-list", 4]], data: { holds: "PictureCard" }, footprint: "whole", most: 24, of: "cards",
    when: "Cards led by a picture, each leading to a page of its own: three across on a desk, one under another on a phone." },
  PictureCard: { fits: [["cards", 2]], data: { fields: { title: "title!", picture: "picture", alt: "text", line: "text", href: "link" } }, footprint: "half",
    when: "One card of Cards: a picture, a title, a line and one link." },
  PillsOne: { fits: [["choose-one", 2]], data: { fields: { "items[].id": "id!", "items[].label": "title!", "items[].n": "number" } }, footprint: "compact", least: 2, of: "choices",
    when: "One of more than four choices, or of choices with counts: it scrolls sideways on a phone where Seg would crowd." },
  Fetched: { fits: [["sources", 3]], data: { fields: { at: "time!" } }, footprint: "compact",
    when: "When the page's data was read: \"Read 3 minutes ago.\" In a page file, at: $read.source is when the page itself last read it, kept true across re-reads (v0.3.331)." },
  Tiles: { fits: [["choose-one", 3]], data: { fields: { "options[].value": "id!", "options[].label": "title!", "options[].hint": "text" } }, footprint: "half", least: 2, most: 8, of: "choices",
    when: "One of a few big choices, each with a hint." },
  TilesMany: { fits: [["choose-many", 2]], data: { fields: { "options[].value": "id!", "options[].label": "title!", "options[].hint": "text" } }, footprint: "half", least: 2, most: 8, of: "choices",
    when: "Several of a few big choices, each with a hint." },
  Panels: { fits: [["desk", 1]], data: { holds: "Panel" }, footprint: "whole", most: 8, of: "panels",
    when: "Panels the reader arranges, the order and sizes kept for them; only where the reader should arrange." },
  Panel: { fits: [["desk", 2]], data: { fields: { id: "id!", title: "title!" } }, footprint: "half",
    when: "One panel of Panels: its id, its title, its size to start with." },
  Empty: { fits: [["nothing", 1]], data: { fields: { title: "title!", line: "text", href: "link", link: "text" } }, footprint: "compact",
    when: "What a part says when its data has nothing: a title, a line, a way on." },
  Note: { fits: [["notice", 1]], data: { fields: { text: "text!", title: "title", tone: "tone" } }, footprint: "compact",
    when: "A callout whose tone matters (info, warn, alert), told by a glyph and a word." },
  Timeline: { fits: [["events", 1]], data: { fields: { "items[].when": "time!", "items[].title": "title!", "items[].said": "text", "items[].line": "text", "items[].tag": "text", "items[].tone": "tone" } }, footprint: "whole", most: 50, of: "events",
    when: "Things that happened, read down newest first; it sorts by when." },
  HowTo: { fits: [["how-to", 1]], data: { fields: { "steps[].title": "title!", "steps[].text": "text", "steps[].picture": "picture", "steps[].alt": "text" } }, footprint: "whole", most: 12, of: "steps",
    when: "Numbered steps to read and follow, each a title, its words and a picture where one helps." },
  Gallery: { fits: [["pictures", 1]], data: { fields: { "pictures[].src": "picture!", "pictures[].alt": "title!", "pictures[].caption": "text" } }, footprint: "half", most: 60, of: "pictures",
    when: "Pictures that are the thing: small squares, each opening whole in a drawer with Previous and Next." },
};
