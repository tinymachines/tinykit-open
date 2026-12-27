// The widget registry (the app language v0, docs/app-language.md): the kit's widgets a page file may name. `kit gen`
// compiles `widget: Stat` by this file alone, and fails a page that names a widget, a prop or an event it does not
// list, saying what it does list. test/registry.test.ts reads each widget's TypeScript props with the compiler and
// fails when an entry disagrees: a prop renamed, retyped, added or removed without its entry.
//
// Fifty-six: v0's seventeen; the map, the plot, the graph and two bar charts; Code, Fold and Mag; the first display
// batch: a page in a window (PageWindow), a sparkline, lines over steps, bars a day, a heat grid, a meter and a
// progress bar; and the tap-to-open batch: a press (Press), a drawer (Tray), a list of rows a reader taps into
// (Items, Item), a key-and-value sheet (Facts), cards (Cards, PictureCard), one of many as pills (PillsOne), when it
// was read (Fetched) and tiles (Tiles, TilesMany); and panels the reader arranges (Panels, Panel), their layout kept
// as a preference under a name the page gives, not as state; and the shapes that had no widget: an empty state
// (Empty), a callout (Note), a timeline (Timeline), the steps of a how-to (HowTo) and a gallery whose pictures open
// whole in a drawer (Gallery). Then a model's drawing (ModelDiagram) and a notebook (Notebook); a timeline bar, the
// key its kinds share with others and a project's card (TimelineBar, Legend and ProjectCard); a job's steps
// (JobSteps). Left out still: anything that reads a server itself or sends to one, anything whose props are functions
// data cannot say (Steps' canNext), and a plate placed over a live view (ReadPanel). docs/app-language-primer.md
// lists them for agents.
import type { WidgetEntry } from "./types";
export type { EventSpec, PropSpec, PropType, WidgetEntry } from "./types";

const TONES = ["blue", "ochre", "teal", "grey", "deep", "tint"] as const;

// The map, the plot, the graph and the two bar charts. A point's lon and lat are `must`: a row from data without them
// is left out, since 0, 0 is a place it never was. So is its id, and a node's and an edge's ends: a row with no id
// was kept with an empty one, and a map whose picked state was empty opened it by itself.
const TONE5 = { oneOf: ["blue", "ochre", "teal", "deep", "grey"] } as const, TONE6 = { oneOf: ["blue", "ochre", "teal", "deep", "grey", "alert"] } as const;
const GEO_POINT = { record: {
  id: { type: "name", required: true, must: true }, lon: { type: "number", required: true, must: true }, lat: { type: "number", required: true, must: true }, label: { type: "text", required: true },
  sub: { type: "text" }, href: { type: "address" }, tone: { type: TONE5 }, r: { type: "number" },
} } as const;
const AXIS = { record: { kind: { type: { oneOf: ["time", "linear", "log"] } }, label: { type: "text" }, unit: { type: "text" }, min: { type: "number" }, max: { type: "number" } } } as const;
// an axis of names (the across axis only: the scales up the sides have none). A tick with no place is left out
const ACROSS = { record: { ...AXIS.record, ticks: { type: { list: { record: { at: { type: "number", required: true, must: true }, label: { type: "text", required: true } } } } } } } as const;
const SIDE = { oneOf: ["left", "right"] } as const;

/** kinds several figures share (lib/kindtones) */
const KINDS = { list: { record: { id: { type: "name", required: true, must: true }, label: { type: "text", required: true }, tone: { type: TONE6, required: true } } } } as const;

export const WIDGETS: readonly WidgetEntry[] = [
  {
    name: "Stat", from: "components/Stat", export: "Stat", what: "one measured number: its name, the number, its unit, a line under it",
    props: { k: { type: "node", required: true, bind: true }, v: { type: "node", required: true, bind: true }, unit: { type: "text", bind: true }, note: { type: "node", bind: true } },
    events: {}, left: [],
  },
  {
    name: "Stats", from: "components/Stat", export: "Stats", what: "a row of Stat that wraps",
    props: { label: { type: "text", bind: true } }, events: {}, children: { as: "blocks", required: true, only: ["Stat"] }, left: [],
  },
  {
    name: "Tag", from: "components/Tag", export: "Tag", what: "a small label in one of the kit's six tones",
    props: { tone: { type: { oneOf: TONES, fallback: "grey" }, bind: true }, small: { type: "flag" }, title: { type: "text", bind: true } },
    events: {}, children: { as: "text", required: true }, left: [],
  },
  {
    name: "HealthTag", from: "components/HealthTag", export: "HealthTag", what: "whether something works: live, warn, fail or quiet, by glyph and word",
    props: { state: { type: { oneOf: ["live", "warn", "fail", "quiet"], fallback: "quiet" }, required: true, bind: true }, title: { type: "text", bind: true }, small: { type: "flag" } },
    events: {}, children: { as: "text", required: false }, left: [],
  },
  {
    name: "StatusTag", from: "components/StatusTag", export: "StatusTag", what: "what kind of number it is: measured, model or wild",
    props: { kind: { type: { oneOf: ["measured", "model", "wild"], fallback: "wild" }, required: true, bind: true } },
    events: {}, left: [],
  },
  {
    name: "Table", from: "components/Table", export: "Table", what: "rows as a table (a card a row on a phone): rows the page holds, its page and its order kept in state; or, with rows that are a paged api source, a list the server gives a page at a time (server-paged: Previous, Next, the total from the answer)",
    props: {
      rows: { type: { list: "text" }, required: true, bind: true, to: "server", made: "ServerPage<T> | undefined" },
      key: { type: "name", required: true, to: "rowKey", made: "(row: T, i: number) => string" },
      id: { type: "name", to: "rowId", made: "(row: T) => string | undefined" },
      cols: { type: { list: "text" }, required: true, made: "Column<T>[]" },
      per: { type: "number", to: "server", made: "ServerPage<T> | undefined" },
      page: { type: "number", bind: true, to: "server", made: "ServerPage<T> | undefined" },
      sort: { type: "name", bind: true, to: "server", made: "ServerPage<T> | undefined" },
      sortable: { type: { list: "name" }, bind: true, to: "cols", made: "Column<T>[]" },
      unit: { type: "pair" },
      empty: { type: "node", bind: true },
      caption: { type: "node", bind: true },
      captionHidden: { type: "flag" },
    },
    events: { page: { prop: "server", gives: "number", made: true }, sort: { prop: "server", gives: "text", made: true } },
    left: ["rows", "rowClass", "page", "cards", "className"],
  },
  {
    name: "Paging", from: "components/Table", export: "Paging", what: "the line under a list shown some at a time: how many of how many, Show more, All",
    props: {
      of: { type: { list: "text" }, required: true, bind: true, to: "p", made: "Paged<unknown>" },
      shown: { type: "number", required: true, bind: true, to: "p", made: "Paged<unknown>" },
      step: { type: "number", to: "p", made: "Paged<unknown>" },
      unit: { type: "pair" },
    },
    events: { shown: { prop: "p", gives: "number", made: true } }, left: [],
  },
  {
    name: "Pills", from: "components/Pills", export: "Pills", what: "a row of toggles with counts that sets a filter: All, then one a kind",
    props: {
      items: { type: { list: { record: { id: { type: "name", required: true }, label: { type: "node", required: true }, n: { type: "number", required: true }, title: { type: "text" } } } }, required: true, bind: true },
      picked: { type: { list: "name" }, required: true, bind: true },
      label: { type: "text", required: true, bind: true },
      all: { type: "text", bind: true },
      total: { type: "number", bind: true },
    },
    events: { toggle: { prop: "onToggle", gives: "text", required: true }, clear: { prop: "onClear", gives: "nothing", required: true } }, left: [],
  },
  {
    name: "Seg", from: "components/Fields", export: "Seg", what: "one choice of a few, as a row of buttons",
    props: {
      label: { type: "text", required: true, bind: true },
      options: { type: { list: { record: { id: { type: "name", required: true }, label: { type: "text", required: true } } } }, required: true, bind: true },
      value: { type: "name", required: true, bind: true },
      hideLabel: { type: "flag" },
    },
    events: { change: { prop: "onChange", gives: "text", required: true } }, left: [],
  },
  {
    name: "HBars", from: "components/Charts", export: "HBars", what: "a few named numbers as bars across, the longest first",
    props: {
      rows: { type: { list: { record: { label: { type: "text", required: true }, value: { type: "number", required: true }, note: { type: "text" } } } }, required: true, bind: true },
      label: { type: "text", required: true, bind: true }, unit: { type: "text", bind: true }, max: { type: "number", bind: true },
    },
    events: {}, left: ["fmt"],
  },
  {
    name: "Markdown", from: "components/Markdown", export: "Markdown", what: "Markdown drawn as the kit draws it, in its safe mode: HTML in it is shown as text",
    props: { md: { type: "text", required: true, bind: true }, math: { type: "flag" }, outside: { type: { list: "name" } } },
    events: {}, fixed: { safe: true }, left: ["link", "className", "safe", "fromData"],
  },
  {
    name: "Band", from: "components/Band", export: "Band", what: "a block in a story's own colours (one of the app's accents)",
    props: { accent: { type: "name", required: true, bind: true }, as: { type: { oneOf: ["div", "section", "a", "header", "article"], fallback: "div" } }, href: { type: "address", bind: true } },
    events: {}, children: { as: "blocks", required: true }, left: ["className", "onClick"],
  },
  {
    name: "Hero", from: "components/Hero", export: "Hero", what: "the app's mark beside a page's first words",
    props: { mark: { type: "address", bind: true }, size: { type: "number" } },
    events: {}, children: { as: "blocks", required: true }, left: [],
  },
  {
    name: "KindBadge", from: "components/KindBadge", export: "KindBadge", what: "one of the app's kinds of event: its glyph in its colour, and its name",
    props: { kind: { type: "name", required: true, bind: true }, severity: { type: "number", bind: true }, time: { type: "name", bind: true }, chip: { type: "flag" }, small: { type: "flag" } },
    events: {}, children: { as: "text", required: false }, left: ["def"],
  },
  {
    name: "Mag", from: "components/Mag", export: "Mag", what: "a magnitude as a badge: the number in a block that grows with its band, the band said in words",
    props: { value: { type: "value", required: true, bind: true, nullable: true }, band: { type: { oneOf: ["low", "medium", "high", "critical", "unscored"], fallback: "unscored" }, required: true, bind: true }, small: { type: "flag" } },
    events: {}, left: [],
  },
  {
    name: "Fold", from: "components/Fold", export: "Fold", what: "a part of the page a reader opens: its name on a line, what it holds under it",
    props: { label: { type: "text", required: true, bind: true }, open: { type: "flag" } },
    events: {}, children: { as: "blocks", required: true }, left: [],
  },
  {
    name: "Code", from: "components/Code", export: "Code", what: "words set as they are written, in the code face: a value as JSON, a command",
    props: { label: { type: "text", bind: true } },
    events: {}, children: { as: "text", required: true }, left: [],
  },
  {
    name: "SourceChip", from: "components/SourceChip", export: "SourceChip", what: "a number's source, right beside the number",
    props: { source: { type: "text", required: true, bind: true }, licence: { type: "text", bind: true }, href: { type: "address", bind: true }, at: { type: "name", bind: true } },
    events: {}, left: [],
  },
  {
    name: "Provenance", from: "components/Provenance", export: "Provenance", what: "where a page's numbers come from: who measured them, the licence, the snapshot",
    props: {
      sources: { type: { list: "text" }, required: true, bind: true }, licence: { type: "text", bind: true }, organizedBy: { type: "text", bind: true },
      snapshot: { type: { record: { date: { type: "name", required: true }, rows: { type: "number" }, bytes: { type: "number" }, url: { type: "address" }, unit: { type: "pair" } } }, bind: true },
      span: { type: { record: { start: { type: "name", required: true }, end: { type: "name", required: true } } }, bind: true },
      sha256: { type: "name", bind: true }, note: { type: "text", bind: true }, title: { type: "text", bind: true },
    },
    events: {}, left: [],
  },
  {
    name: "Filter", from: "components/FilterField", export: "FilterField", what: "a text filter field over a list the page holds",
    props: { label: { type: "text", required: true, bind: true }, value: { type: "text", required: true, bind: true }, placeholder: { type: "text", bind: true }, id: { type: "name" } },
    events: { change: { prop: "onChange", gives: "text", required: true } }, left: [],
  },
  {
    name: "GeoMap", from: "components/GeoMap", export: "GeoMap", what: "a map of the Earth that turns and zooms: one pin or a handful (points), tens of thousands drawn as density far out (many), tracks through their fixes coloured on a scale (lines)",
    props: {
      label: { type: "text", required: true, bind: true },
      points: { type: { list: GEO_POINT }, bind: true }, many: { type: { list: GEO_POINT }, bind: true },
      lines: { type: { list: { record: { id: { type: "name", required: true, must: true }, label: { type: "text", required: true },
        fixes: { type: { list: { record: { lon: { type: "number", required: true, must: true }, lat: { type: "number", required: true, must: true }, v: { type: "number" }, label: { type: "text" } } } }, required: true } } } }, bind: true },
      // an area: its rings, each a list of [lon, lat], the first its edge and the rest holes in it. One with no ring is
      // left out
      areas: { type: { list: { record: { id: { type: "name", required: true, must: true }, label: { type: "text", required: true }, sub: { type: "text" },
        rings: { type: { list: { list: "number-pair" } }, required: true, must: true }, tone: { type: TONE6 } } } }, bind: true },
      scale: { type: { record: { min: { type: "number", required: true }, max: { type: "number", required: true }, unit: { type: "text" }, label: { type: "text", required: true } } }, bind: true },
      center: { type: "number-pair", bind: true }, zoom: { type: "number", bind: true }, height: { type: "number" }, fit: { type: "flag" }, picked: { type: "name", bind: true },
    },
    // a page file's rows may all lack a place: the map says so, where a hand-written one stays a bare globe
    events: { pick: { prop: "onPick", gives: "record", made: true } }, fixed: { noPlace: "words" }, left: ["className", "noPlace"],
  },
  {
    name: "Plot", from: "components/Plot", export: "Plot", what: "readings against time or against a value: lines or dots, one scale or a left and a right one, with marked moments, shaded ranges and reference lines",
    props: {
      label: { type: "text", required: true, bind: true },
      series: { type: { list: { record: { name: { type: "text", required: true },
        points: { type: { list: { record: { x: { type: "moment", required: true }, y: { type: "number", required: true, nullable: true }, label: { type: "text" }, id: { type: "name" },
          lo: { type: "number" }, hi: { type: "number" }, href: { type: "address" } } } }, required: true },
        axis: { type: SIDE }, kind: { type: { oneOf: ["line", "points"] } }, colour: { type: "number" }, dash: { type: { oneOf: ["dash", "dot"] } }, labels: { type: "flag" } } } }, required: true, bind: true },
      x: { type: ACROSS, bind: true, made: "PlotAxis" }, y: { type: AXIS, bind: true, made: "PlotAxis" }, y2: { type: AXIS, bind: true, made: "PlotAxis" },
      marks: { type: { list: { record: { at: { type: "moment", required: true }, label: { type: "text", required: true } } } }, bind: true },
      bands: { type: { list: { record: { from: { type: "number", required: true }, to: { type: "number", required: true }, label: { type: "text", required: true }, axis: { type: SIDE } } } }, bind: true },
      refs: { type: { list: { record: { at: { type: "number", required: true }, label: { type: "text", required: true }, across: { type: "flag" }, axis: { type: SIDE }, slope: { type: "number" } } } }, bind: true },
      height: { type: "number" },
    },
    events: { pick: { prop: "onPick", gives: "record", made: true } }, left: ["className"],
  },
  {
    name: "Graph", from: "components/Graph", export: "Graph", what: "things and what joins them, drawn as a graph a reader can turn, search and filter: each node of a type, each edge with a verdict",
    props: {
      label: { type: "text", required: true, bind: true },
      nodes: { type: { list: { record: { id: { type: "name", required: true, must: true }, label: { type: "text", required: true }, type: { type: "name", required: true }, size: { type: "number" }, sub: { type: "text" }, href: { type: "address" } } } }, required: true, bind: true },
      edges: { type: { list: { record: { from: { type: "name", required: true, must: true }, to: { type: "name", required: true, must: true }, verdict: { type: "name" }, label: { type: "text" } } } }, required: true, bind: true },
      types: { type: { map: { record: { label: { type: "text", required: true }, tone: { type: TONE6 } } } }, bind: true },
      verdicts: { type: { map: { record: { label: { type: "text", required: true }, line: { type: { oneOf: ["solid", "dashed", "dotted"] } }, tone: { type: TONE6 } } } }, bind: true },
      height: { type: "number" },
    },
    events: { pick: { prop: "onPick", gives: "record", made: true } }, left: ["className"],
  },
  // components/Notebook with an address in place of its function; the open entry is in the page's address
  {
    name: "Notebook", from: "components/ReadNotebook", export: "ReadNotebook", what: "a shelf of entries with one open: its Markdown read from the app's own API, its figures under it, and an address of its own",
    props: {
      label: { type: "text", required: true, bind: true },
      entries: { type: { list: { record: { name: { type: "name", required: true, must: true }, title: { type: "text" }, line: { type: "text" }, date: { type: "name" }, size: { type: "number" }, kind: { type: "name" },
        figures: { type: { list: { record: { src: { type: "address", required: true }, alt: { type: "text", required: true }, caption: { type: "text" } } } } } } } }, required: true, bind: true },
      from: { type: "own-path", required: true, bind: true }, param: { type: "name" }, outside: { type: { list: "name" } },
    },
    events: {}, left: [],
  },
  // the drawing, in the page: its description is one value of the page's, whole
  {
    name: "ModelDiagram", from: "components/ModelDiagram", export: "ModelDiagram", what: "a model's architecture drawn from its description, the whole model or one block, in the theme's colours at the width there is",
    props: { description: { type: "data", required: true, bind: true }, zoom: { type: { oneOf: ["model", "block"], fallback: "model" }, bind: true }, small: { type: "flag" }, caption: { type: "node", bind: true } },
    events: {}, left: [],
  },
  // kinds are given to each figure that draws them, and to the one Legend above, so a colour means one thing
  {
    name: "TimelineBar", from: "components/TimelineBar", export: "TimelineBar", what: "what was done in the order it was done: one bar, a part a piece as wide as the time it took, in its kind's tone",
    props: {
      label: { type: "text", required: true, bind: true },
      segments: { type: { list: { record: { kind: { type: "name", required: true, must: true }, seconds: { type: "number", required: true, must: true }, n: { type: "number" }, running: { type: "flag" }, title: { type: "text" } } } }, required: true, bind: true },
      kinds: { type: KINDS, required: true, bind: true }, height: { type: "number" }, legend: { type: "flag" },
    },
    events: {}, left: [],
  },
  {
    name: "Legend", from: "components/Charts", export: "KindLegend", what: "the key to kinds that several figures share: each kind's name beside its tone",
    props: { kinds: { type: KINDS, required: true, bind: true } }, events: {}, left: [],
  },
  {
    name: "JobSteps", from: "components/JobSteps", export: "JobSteps", what: "a job's steps in order, each with its state (done, now, todo, stopped) as fields say it; it follows nothing itself",
    props: {
      label: { type: "text", required: true, bind: true },
      steps: { type: { list: { record: { label: { type: "text", required: true }, state: { type: { oneOf: ["done", "now", "todo", "stopped"], fallback: "todo" }, required: true }, line: { type: "text" } } } }, required: true, bind: true },
    },
    events: {}, left: [],
  },
  {
    name: "ProjectCard", from: "components/ProjectCard", export: "ProjectCard", what: "how a project is doing: its mark, its state in a word, what runs and how far, what finished last, and the way to its page",
    props: {
      name: { type: "text", required: true, bind: true }, mark: { type: "address", bind: true },
      state: { type: { oneOf: ["live", "warn", "fail", "quiet"], fallback: "quiet" }, required: true, bind: true }, word: { type: "text", bind: true }, about: { type: "node", bind: true },
      now: { type: { record: { title: { type: "text", required: true }, n: { type: "number" }, of: { type: "number" }, line: { type: "text" } } }, bind: true },
      last: { type: { record: { title: { type: "text", required: true }, at: { type: "name" }, failed: { type: "flag" } } }, bind: true },
      href: { type: "address", bind: true },
    },
    events: {}, children: { as: "blocks", required: false, only: ["TimelineBar"] }, left: [],
  },
  {
    name: "StackBars", from: "components/Bars", export: "StackBars", what: "counts a step (a day, a year), each bar stacked by kind, with marked steps",
    props: {
      days: { type: { list: { record: { t: { type: "name", required: true }, v: { type: { list: "number" }, required: true, nullable: true } } } }, required: true, bind: true },
      series: { type: { list: "text" }, required: true, bind: true }, rest: { type: "text", bind: true }, label: { type: "text", required: true, bind: true },
      max: { type: "number", bind: true }, height: { type: "number" },
      marks: { type: { list: { record: { at: { type: "name", required: true }, label: { type: "text", required: true } } } }, bind: true },
      step: { type: "pair" },
    },
    events: {}, left: ["className"],
  },
  {
    name: "BinBars", from: "components/Charts", export: "BinBars", what: "a count in each of a row of bins (a month, a tenth of magnitude), one or two series, with marked bins",
    props: {
      bins: { type: { list: { record: { t: { type: "name", required: true }, v: { type: { list: "number" }, required: true } } } }, required: true, bind: true },
      names: { type: { list: "text" }, required: true, bind: true },
      marks: { type: { list: { record: { at: { type: "number", required: true }, label: { type: "text", required: true } } } }, bind: true },
      label: { type: "text", required: true, bind: true }, unit: { type: "text", bind: true },
    },
    events: {}, left: ["fmt"],
  },
  // v0.3.324, the first display batch (agents never used the tap-to-open pieces). PageWindow is the one that opens
  // more: another page live in a window, asked for only once it is shown (its frame is lazy, so in a closed Fold it
  // waits for the tap) or once `load` holds, and Leave sets the page's state back. Its address is held like any address
  // a value has a part in, and the window itself frames only this site's pages or another site's https page
  // (lib/insite), never one a browser would read another way.
  {
    name: "PageWindow", from: "components/PageWindow", export: "PageWindow", what: "another page shown live in a window with a short head (its title, a kicker, Go there or In its own tab, Leave), its frame asked for only once it is shown or `load` holds",
    props: {
      src: { type: "address", required: true, bind: true }, title: { type: "text", required: true, bind: true }, kicker: { type: "node", bind: true },
      load: { type: "flag", bind: true }, kit: { type: "flag" }, fill: { type: "flag" },
    },
    events: { leave: { prop: "onLeave", gives: "nothing" } }, left: ["head"],
  },
  {
    name: "Sparkline", from: "components/Sparkline", export: "Sparkline", what: "a run of readings as one small line, with a dashed rule where it should be",
    props: {
      values: { type: { list: "number" }, required: true, bind: true }, label: { type: "text", required: true, bind: true },
      ideal: { type: "number", bind: true }, idealLabel: { type: "text", bind: true }, min: { type: "number", bind: true }, max: { type: "number", bind: true },
    },
    events: {}, left: ["className"],
  },
  {
    name: "Lines", from: "components/Charts", export: "Lines", what: "a few series over the same steps as lines, each named where it ends or in a legend, a missing reading a gap",
    props: {
      series: { type: { list: { record: { name: { type: "text", required: true }, values: { type: { list: "number" }, required: true, gaps: true }, dashed: { type: "flag" } } } }, required: true, bind: true },
      steps: { type: { list: "text" }, required: true, bind: true }, label: { type: "text", required: true, bind: true },
      unit: { type: "text", bind: true }, min: { type: "number", bind: true }, max: { type: "number", bind: true }, named: { type: "flag" },
    },
    events: {}, left: ["fmt"],
  },
  {
    name: "Bars", from: "components/Bars", export: "Bars", what: "a count a day (or a step) as a row of bars, a day with no reading left empty",
    props: {
      days: { type: { list: { record: { t: { type: "name", required: true }, v: { type: "number", required: true, nullable: true }, cls: { type: "name" }, title: { type: "text" } } } }, required: true, bind: true },
      label: { type: "text", bind: true }, said: { type: "text", bind: true }, max: { type: "number", bind: true }, height: { type: "number" },
    },
    events: {}, left: ["className"],
  },
  {
    name: "HeatGrid", from: "components/HeatGrid", export: "HeatGrid", what: "counts in a grid of cells, row by row, each as dark as its share of the most",
    props: {
      cells: { type: { list: "number" }, required: true, bind: true }, cols: { type: "number", required: true, bind: true }, name: { type: "text", required: true, bind: true },
      max: { type: "number", bind: true }, rowName: { type: "text", bind: true }, colName: { type: "text", bind: true }, unit: { type: "text", bind: true },
    },
    events: {}, left: [],
  },
  {
    name: "Meter", from: "components/Meter", export: "Meter", what: "how much of something there is against where it should be: a bar filled to its value, with marked levels",
    props: {
      value: { type: "number", required: true, bind: true }, label: { type: "text", required: true, bind: true },
      min: { type: "number", bind: true }, max: { type: "number", bind: true },
      marks: { type: { list: { record: { at: { type: "number", required: true }, label: { type: "text", required: true } } } }, bind: true },
      valueText: { type: "text", bind: true }, tone: { type: { oneOf: ["brand", "alert", "teal"], fallback: "brand" }, bind: true },
    },
    events: {}, left: [],
  },
  {
    name: "Progress", from: "components/Meter", export: "Progress", what: "how far along something is, as a bar from 0 to 100 percent",
    props: { percent: { type: "number", required: true, bind: true }, label: { type: "text", required: true, bind: true } },
    events: {}, left: [],
  },
  // v0.3.325, the tap-to-open batch: tap a thing, read more in a drawer. A Tray is drawn while a page's state says so
  // (`when`) and its close sets that state back; a Press or an Item's press opens it.
  {
    name: "Press", from: "components/Press", export: "Press", what: "a press that only changes what the page shows: opens a drawer, shows more, picks a view",
    props: { label: { type: "text", required: true, bind: true }, tone: { type: { oneOf: ["main", "solid", "quiet"], fallback: "solid" }, bind: true }, pressed: { type: "flag", bind: true }, wide: { type: "flag" } },
    events: { press: { prop: "onPress", gives: "nothing", required: true } }, left: [],
  },
  {
    name: "Tray", from: "components/Tray", export: "Tray", what: "a drawer on a phone and a panel on a desk, drawn while the page's state says so, with a close button",
    props: { label: { type: "text", bind: true } },
    events: { close: { prop: "onClose", gives: "nothing", required: true } }, children: { as: "blocks", required: true },
    fixed: { close: true }, left: ["id", "className", "labelledBy", "desk", "close"],
  },
  {
    name: "Items", from: "components/Item", export: "Items", what: "a list of rows a reader taps into, each an Item",
    props: { label: { type: "text", bind: true } }, events: {}, children: { as: "blocks", required: true, only: ["Item"] }, left: [],
  },
  {
    name: "Item", from: "components/Item", export: "Item", what: "one row of Items: a title, a line under it, a value at its end, and a link or a press that gives its id",
    props: {
      id: { type: "name", bind: true }, title: { type: "text", required: true, bind: true }, line: { type: "node", bind: true }, meta: { type: "text", bind: true },
      tag: { type: "text", bind: true }, tone: { type: { oneOf: TONES, fallback: "grey" }, bind: true }, href: { type: "address", bind: true }, current: { type: "flag", bind: true },
    },
    events: { press: { prop: "onPress", gives: "text" } }, left: [],
  },
  {
    name: "Facts", from: "components/Facts", export: "Facts", what: "a key-and-value sheet: a name and its value a line, or two values side by side to compare two things",
    props: {
      rows: { type: { list: { record: { k: { type: "text", required: true }, v: { type: "said" }, b: { type: "said" }, unit: { type: "text" }, href: { type: "address" } } } }, required: true, bind: true },
      label: { type: "text", bind: true }, a: { type: "text", bind: true }, b: { type: "text", bind: true },
    },
    events: {}, left: [],
  },
  {
    name: "Cards", from: "components/Cards", export: "Cards", what: "a grid of PictureCards, three across on a desk and one under another on a phone",
    props: { label: { type: "text", bind: true } }, events: {}, children: { as: "blocks", required: true, only: ["PictureCard"] }, left: [],
  },
  {
    name: "PictureCard", from: "components/PictureCard", export: "PictureCard", what: "a card led by a picture: a cover at a fixed shape, a title, a line, and one link for the whole card",
    props: {
      title: { type: "text", required: true, bind: true }, href: { type: "address", bind: true }, picture: { type: "address", bind: true }, alt: { type: "text", bind: true },
      line: { type: "node", bind: true }, shape: { type: { oneOf: ["16/9", "4/3", "3/2", "1/1"], fallback: "16/9" } }, fit: { type: { oneOf: ["cover", "contain"], fallback: "cover" } }, none: { type: "text", bind: true },
    },
    events: {}, children: { as: "blocks", required: false, only: ["Tag", "HealthTag", "StatusTag", "KindBadge", "Mag"] }, left: [],
  },
  {
    name: "PillsOne", from: "components/PillsOne", export: "PillsOne", what: "one choice of many, as the pills' row: it scrolls sideways on a phone where Seg would crowd",
    props: {
      items: { type: { list: { record: { id: { type: "name", required: true }, label: { type: "node", required: true }, n: { type: "number" }, title: { type: "text" } } } }, required: true, bind: true },
      value: { type: "name", required: true, bind: true }, label: { type: "text", required: true, bind: true },
    },
    events: { change: { prop: "onChange", gives: "text", required: true } }, left: [],
  },
  {
    name: "Fetched", from: "components/Fetched", export: "Fetched", what: "when the page's data was read: \"Read 3 minutes ago.\", the exact time on it",
    props: { at: { type: "name", required: true, bind: true } }, events: {}, left: ["failed"],
  },
  {
    name: "Tiles", from: "components/Tiles", export: "TilesOne", what: "big tiles to pick one on, each a label and a hint",
    props: {
      options: { type: { list: { record: { value: { type: "name", required: true }, label: { type: "text", required: true }, hint: { type: "text" } } } }, required: true, bind: true },
      value: { type: "name", required: true, bind: true }, label: { type: "text", required: true, bind: true },
    },
    events: { pick: { prop: "onPick", gives: "text", required: true } }, left: [],
  },
  {
    name: "TilesMany", from: "components/Tiles", export: "TilesMany", what: "big tiles to pick several on: a press toggles one in a set",
    props: {
      options: { type: { list: { record: { value: { type: "name", required: true }, label: { type: "text", required: true }, hint: { type: "text" } } } }, required: true, bind: true },
      value: { type: { list: "name" }, required: true, bind: true }, label: { type: "text", required: true, bind: true },
    },
    events: { pick: { prop: "onPick", gives: "text", required: true } }, left: [],
  },
  // Panels the reader arranges. The layout is no page state: KeptPanels keeps it as an app preference, desk.<keep>, and
  // the page's state says only whether the reader is arranging. `keep` is written in the page file, never bound, and no
  // two Panels of an app share it (kit gen); the panels are written out, each with an id, so a kept layout always names
  // them.
  {
    name: "Panels", from: "components/KeptPanels", export: "KeptPanels", what: "panels the reader arranges, the order and sizes kept for them under a name the page gives",
    props: {
      keep: { type: "name", required: true }, arrange: { type: "flag", bind: true }, tray: { type: "flag" },
      cols: { type: "number" }, rows: { type: "number" }, row: { type: "number" },
    },
    events: {}, children: { as: "blocks", required: true, only: ["Panel"] }, left: [],
  },
  {
    name: "Panel", from: "components/KeptPanels", export: "Panel", what: "one panel of a Panels: its id, its title, its size to start with, and the blocks it holds",
    props: { id: { type: "name", required: true }, title: { type: "text", required: true, bind: true }, w: { type: "number" }, h: { type: "number" },
      mark: { type: "address", bind: true }, tag: { type: "text", bind: true }, tone: { type: { oneOf: TONES, fallback: "grey" }, bind: true } },
    events: {}, children: { as: "blocks", required: true }, left: [],
  },
  // The shapes that had no widget. Each draws what data gives it; the gallery's open picture is its own, as a fold's
  // open is, so none of them has an event.
  {
    name: "Empty", from: "components/Empty", export: "Empty", what: "what a part of a page says when it has nothing to show: a title, a line, a way on",
    props: { title: { type: "text", required: true, bind: true }, line: { type: "node", bind: true }, href: { type: "address", bind: true }, link: { type: "text", bind: true } },
    events: {}, left: [],
  },
  {
    name: "Note", from: "components/Note", export: "Note", what: "a callout in a tone (info, warn, alert), told by a glyph and a word, never colour alone",
    props: { tone: { type: { oneOf: ["info", "warn", "alert"], fallback: "info" }, bind: true }, title: { type: "text", bind: true } },
    events: {}, children: { as: "text", required: true }, left: [],
  },
  {
    name: "Timeline", from: "components/Timeline", export: "Timeline", what: "things that happened, newest first, one column: a time, a title, a line and a tag",
    props: {
      items: { type: { list: { record: { when: { type: "name", required: true }, said: { type: "text" }, title: { type: "text", required: true }, line: { type: "node" }, tag: { type: "text" }, tone: { type: { oneOf: TONES, fallback: "grey" } } } } }, required: true, bind: true },
      label: { type: "text", bind: true },
    },
    events: {}, left: [],
  },
  {
    name: "HowTo", from: "components/HowTo", export: "HowTo", what: "the numbered steps of a how-to, each a title, its words and a picture where one helps",
    props: {
      steps: { type: { list: { record: { title: { type: "text", required: true }, text: { type: "text" }, picture: { type: "address" }, alt: { type: "text" } } } }, required: true, bind: true },
      label: { type: "text", bind: true },
    },
    events: {}, left: [],
  },
  {
    name: "Gallery", from: "components/Gallery", export: "Gallery", what: "pictures as small squares, each opening the picture whole in a drawer, with Previous and Next",
    props: {
      pictures: { type: { list: { record: { src: { type: "address", required: true }, alt: { type: "text", required: true }, caption: { type: "text" } } } }, required: true, bind: true },
      label: { type: "text", bind: true }, shape: { type: { oneOf: ["1/1", "4/3", "16/9"], fallback: "1/1" } },
    },
    events: {}, left: [],
  },
];

export const REGISTRY: ReadonlyMap<string, WidgetEntry> = new Map(WIDGETS.map((w) => [w.name, w]));
