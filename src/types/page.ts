// The app language, v0: a page as data (docs/app-language.md). This is the compiler's typed form: what `kit gen`
// (bin/pagelang) holds once it has read and checked one src/pages/NAME.page.yaml, and what it writes React from.
// Types only, so a tool or a test can build a page in this form without the compiler.
//
// Eight primitives: page, data, state, widget, layout, each, when, set. Nothing in this form is code: there is no
// function body, no import and no escape hatch. An expression is one of the closed operators below, a formatter is one
// of the ten named ones, and a widget is an entry of the kit's registry (src/registry).

/** One page file, read and checked. */
export interface PageFile {
  /** the file's name without ".page.yaml": the component's name and the key its words are filed under */
  name: string;
  /** the file, from the app's root: "src/pages/events.page.yaml" */
  file: string;
  page: PageHead;
  data: Record<string, DataSource>;
  state: Record<string, StateDef>;
  layout: Block[];
}

/** `page`: the route, the PageInfo entry and the Menu door, from one place. */
export interface PageHead {
  /** "/events" or "/events/:id": a part that starts with a colon is a parameter, read as $param.id */
  path: string;
  params: string[];
  /** the page's name and the words under it. Each may carry a parameter of the path ({$param.id}) and nothing else:
   *  they are the page's head, said before any data is read */
  title: Text;
  description: Text;
  kicker?: string;
  index: boolean;
  card: string;
  /** the page's name and description once its data is here: what the h1 and the tab say then, in place
   *  of `title` and `description`, which stand until it is and in the page table. They may carry the page's data */
  said?: { title?: Text; description?: Text;
    /** whether a search engine may list the page, from its data: a kind held back is a page, and not one
     *  to list */
    index?: Expr;
    /** the tab's whole title, in the page's own form: "{name} - {kind} - Site", where the kit's is the
     *  name, a dot and the app */
    tab?: Text };
  /** the line under the title, where it is not the description: the description is the head's, for a
   *  search engine; this is what a reader sees. It may carry the page's data */
  lede?: Text;
  /** the page is there while this is so: once the data it reads is here and it is not, the page is Not
   *  here (an id nothing has) */
  found?: Expr;
  /** addresses of a page whose path has a parameter that `kit check` opens */
  samples?: string[];
  /** members only: signed out, or where a read answers 401, the kit's sign-in notice stands in place of the
   *  layout, with these words ("Seeing the knocks" before "comes with an account", and the app's own line under it) */
  members?: Members;
  /** a pull at the top of the page reads its api sources again (lib/refresh), as a hand page that hands its
   *  reads to useRefresh does; left out, a pull loads the page again whole */
  refresh?: boolean;
  /** the Menu door the page stands behind (an id among the app's doors); left out, the page is in no door */
  door?: string;
  /** the line under the page's title in the Menu */
  hint?: string;
  /** where it stands behind its door: straight after, or straight before, the page at this address */
  after?: string;
  before?: string;
}

/** `data`: a named source. A static one is a named export of a module in src/data/; an api one is a GET of
 *  an address on the app's own host, read when the page opens and again when a value in its address changes. */
export type DataSource = StaticSource | ApiSource | FromSource | FirstSource | FieldsSource | SeriesSource;

/** A source made from another's data: the first item of a list that matches (`where`), or the entry of a
 *  map under a key (`key`). The kind a roster is of, picked from the list of kinds by the page's parameter. */
export interface FromSource {
  kind: "from";
  of: Expr;
  /** over a list: $item is each item, and the first that matches is the source */
  where?: Expr;
  /** in a map: the entry under this name */
  key?: Expr;
  /** with `where`: every item that matches, as a list, not the first alone: a count of rows that match */
  all?: boolean;
  /** in place of `where` and `key`: the names of a row's places, where the rows are lists and not records
   *  (a track given beside its `track_columns`). Each row is then a record by those names; rows that are records
   *  already stay as they are; a list of rows no names can be given to is no rows, never read by position. */
  columns?: Expr;
  line: number;
}

/** A source that is the first of several that says something: a slot's name, which is the first of
 *  thirteen keys it has, and where it has none its kind and when it was. Each entry is tried in order: a key of a
 *  record, or words whose values must all be there. A value that is one of `not` is passed over (the slot's own id
 *  again, "UNNAMED"). Nothing is left when none says anything. */
export interface FirstSource {
  kind: "first";
  entries: FirstEntry[];
  not: Expr[];
  line: number;
}
export type FirstEntry = { keys: string[]; of: Expr[] } | { text: Text };

/** A record's fields as rows: a slot's facts, each with its own form, and the rest of its record formatted
 *  by what each value is. Each row is { key, label, value, text }. Without `rest` the rows are the fields `keys`
 *  names, in the order written; with it, every field of the record in the record's own order. A field with nothing
 *  in it is no row. */
export interface FieldsSource {
  kind: "fields";
  /** the record, or several laid over each other, a later one's field over an earlier one's */
  of: Expr[];
  keys: FieldForm[];
  rest: boolean;
  /** fields that are never rows: names written in the page file, or a list from data */
  hide?: string[] | Expr;
  /** a field's words where no entry gives them: written in the page file */
  labels?: Record<string, string>;
  limit?: number;
  /** the records inside the record, in place of its plain fields: each a row { key, label, rows }, where
   *  rows are that record's own fields, for a fold a record */
  nested?: boolean;
  line: number;
}
/** One entry of `keys`: which fields it is for (a name, or a pattern with *), and how such a field is said. The first
 *  entry that is for a field, and whose `when` is so, says it. In it $item is the field: $item.key, $item.value, and
 *  $item.record (the whole record, for a field beside it). */
export interface FieldForm {
  key: string[];
  label?: Text;
  /** the value as words; without it the value is said by what it is (the `auto` formatter) */
  text?: Text;
  when?: Expr;
  /** false: a 0 is no row (a count of nothing swept, not a measured zero) */
  zero?: boolean;
}

/** One series per numeric field of a list of rows, as a Plot takes them: [{ name, key, points: [{ x, y }] }].
 *  x is the first of `x` a row has; a row without one is left out. y is the field's number in that row, and nothing
 *  where the row has none: a gap in the line, never a join over it. A field is a series when two rows or more have a
 *  number for it. */
export interface SeriesSource {
  kind: "series";
  of: Expr;
  /** the fields that may be a row's x, tried in order */
  x: string[];
  /** fields that are no series (names, or patterns with *): ids, places */
  not: string[];
  /** just these fields, in this order */
  only?: string[];
  labels?: Record<string, string>;
  limit?: number;
  /** rows grouped into series: one series for each value of `field`, each row a point of its own */
  by?: { field: string; y: string; label?: string; id?: string; as: "points" | "line" };
  line: number;
}

/** What a members-only page or source says to a reader who is signed out: `what` before "comes with an
 *  account", and `why`, the app's own line under it. Each is the kit's own words where it is left out. */
export interface Members { what?: string; why?: string }

/** An api source: `api:` and what goes with it. Nothing but a same-origin GET can be said. */
export interface ApiSource {
  kind: "api";
  /** members only: nothing is asked until the account has answered, nor while nobody is signed in; a 401 is
   *  the kit's sign-in notice in its line's place, a 403 a line that says the reader's account may not see it */
  members?: Members;
  /** read again every so many seconds while the page is shown; 5 at the least */
  every?: number;
  /** how many seconds an answer may take; 30 unless said */
  within?: number;
  /** the list keeps the reader's place while they are in it: the field that tells its rows apart, and
   *  where the list is in what the source gives */
  hold?: { key: string[]; rows: string };
  /** read again as soon as the app's server sends the mesh a message of one of these kinds */
  nudge?: string[];
  /** what the answer must hold, by pointers from what the source gives: `has` there and not null, `rows` a
   *  list with at least one row */
  must?: { has?: string[]; rows?: string[] };
  /** a feed: the source is a websocket at `path` on the app's own host, and its data the list of the last
   *  `keep` messages, the newest first. The page only listens. `path` is then a path written whole, with no value in
   *  it. */
  feed?: {
    keep: number;
    /** the fields a message must have, with something said in each: one that lacks any is dropped and counted */
    needs: string[];
    /** the field that tells two messages apart: one sent twice is drawn once */
    key?: string;
    /** what tells two messages apart, tried in order: a field, or several together */
    keys?: (string | string[])[];
    /** the field that holds a message's time: the list is ordered by it */
    time?: string;
    /** an address read once, with a GET, to fill the list before the first message, and where the list is in it */
    start?: string;
    rows?: string;
    /** which messages are the page's: for each field, the values it may have; the rest are passed over, not counted */
    only?: Record<string, (string | number | boolean)[]>;
    /** a keep-alive: a fixed word sent every so many seconds while the line is open */
    ping?: { say: string; every: number };
  };
  /** the languages the API answers in beside English: $lang in the address is the reader's where it is one
   *  of these and "en" where it is not; one that answers 404 is asked for again in English */
  lang?: string[];
  /** the path, from "/": its words, and values of the page's parameters and state, each written as one part of it */
  path: Text;
  /** more of the address: each key's value is written, or a parameter or a state; an empty one is left out */
  query: Record<string, Expr>;
  /** an RFC 6901 pointer into the answer: what `$data.name` is */
  pointer?: string;
  /** what is being read, for the kit's line while it is ("the roster"): words of the page's own */
  label?: string;
  /** the source is asked only while this is so: a held kind's roster, a placeless kind's pins, are not
   *  asked at all, and nothing that reads them is drawn. It may read the page's parameters, its state and other
   *  sources' data, never its own */
  when?: Expr;
  /** shown until the answer comes: a static source */
  snapshot?: StaticSource;
  /** a list the server gives a page at a time: the page and the order are states of the page (kept in the address) */
  paged?: {
    per: number;
    /** the state that keeps the page, from 1 */
    page: string;
    /** the state that keeps the order ("-mag": mag, high to low); none when the list has one order */
    sort?: string;
    /** how the page is asked for: limit and offset, or page and per */
    as: "offset" | "page";
    /** how the order is sent: "signed" is sort=-mag for mag, high to low; "desc" is sort=mag&desc=true */
    order?: "signed" | "desc";
    /** the keys the server sorts by, from data: an order by any other key is not sent, and no head shows it */
    sortable?: Expr;
    /** pointers into the answer: its rows and how many the server has in all */
    rows: string;
    total: string;
  };
  line: number;
}

export interface StaticSource {
  kind: "static";
  /** the module's name in src/data/, without its extension */
  module: string;
  export: string;
  /** an RFC 6901 pointer into the export: "/kinds/0" */
  pointer?: string;
  /** the same data in other languages, by their ids: the reader's is shown, English where theirs is not here */
  lang?: Record<string, { module: string; export: string; pointer?: string }>;
  /** where the page file says it */
  line: number;
}

export type StateType = "text" | "number" | "flag" | "one-of" | "set";
export type StateValue = string | number | boolean | string[];
/** `state`: a named value, kept in the address (a query parameter) or in the page (local). */
export interface StateDef {
  in: "address" | "local";
  /** the query parameter's name (the state's own name unless the file says otherwise) */
  param: string;
  type: StateType;
  /** the values a one-of may take, and those a set may hold when the file names them */
  options?: string[];
  default: StateValue;
}

export type Block = WidgetBlock | LayoutBlock | ProseBlock | EachBlock | WhenBlock;
export type LayoutKind = "section" | "panel" | "split" | "stack" | "row" | "rail";

/** `widget`: a kit widget by its registry name. */
export interface WidgetBlock {
  kind: "widget";
  widget: string;
  props: Record<string, Value>;
  /** `set`: each event of the widget and the state it assigns, the only thing an event may do */
  on: Record<string, SetAction>;
  /** a container's blocks (Stats, Band, Hero) */
  children?: Block[];
  /** the hosts an address in this widget that is a value from data may point to, beside this site: a
   *  chip's or a Band's `href`, a snapshot's `url`, a map point's or a graph node's `href`. Each written whole. */
  outside?: string[];
  line: number;
}
/** `layout`: the kit's page skeleton. */
export interface LayoutBlock {
  kind: LayoutKind;
  /** a section's or a panel's heading */
  title?: Text;
  id?: string;
  blocks: Block[];
  line: number;
}
/** `layout`'s prose: Markdown, drawn by the kit's Markdown in its safe mode (HTML in it is shown as text). */
export interface ProseBlock { kind: "prose"; text: Text; line: number }
/** `each`: a block repeated over a list. */
export interface EachBlock extends Query {
  kind: "each";
  /** the field of an item that names it (React's key); the item's place in the list when left out */
  key?: string;
  blocks: Block[];
  /** said when the list, after `where`, is empty */
  empty?: Text;
  line: number;
}
/** `when`: a block shown while an expression is true. */
export interface WhenBlock { kind: "when"; test: Expr; blocks: Block[]; line: number }

/** A list, narrowed, ordered and cut: `each`'s clauses, and a list prop's ({ each, where, sort, limit }). */
export interface Query {
  of: Expr;
  where?: Expr;
  sort?: { field: string[]; desc: boolean }[];
  limit?: Expr;
  /** at most this many, taken evenly through the list, the first and the last always among them: a track of
   *  4,724 fixes drawn as 2,000 */
  thin?: Expr;
  /** each over a map's entries: the items are { key, value }, one an entry, where the data is a map */
  entries?: boolean;
  /** a list prop's each only: each item made a row of the widget's, field by field ({ id: $item.slot_id }) */
  as?: Record<string, Value>;
}

/** What a prop holds. */
export type Value =
  | { kind: "literal"; value: string | number | boolean | null }
  | { kind: "expr"; expr: Expr }
  | Text
  | { kind: "list"; items: Value[] }
  | { kind: "record"; fields: Record<string, Value> }
  | ({ kind: "query" } & Query)
  | { kind: "cols"; cols: (TableCol | ColsFrom)[] };

/** Text that may carry {binding|formatter}: plain parts and filled ones. */
export interface Text { kind: "text"; parts: (string | TextPart)[] }
export interface TextPart { expr: Expr; formats: Format[] }
export type FormatName = "date" | "time" | "number" | "round" | "bytes" | "plural" | "cut" | "upper" | "link" | "map" | "auto" | "band" | "json" | "outside" | "ago" | "local";
export interface Format {
  name: FormatName;
  args: (string | number)[];
  /** map's inline table, and what any other value becomes ("*") */
  table?: Record<string, string>;
  else?: string;
}

/** `read`: when the page itself last read an api source, "$read.knocks", a moment; nothing before it has */
/** `lang`: the language the page is read in, "ja", read whole */
export type Root = "data" | "state" | "item" | "param" | "event" | "read" | "lang";
export type Compare = "==" | "!=" | "<" | "<=" | ">" | ">=";
/** The closed expressions: paths, comparisons, and or not, in, contains (case-blind), count() and sum(), and
 *  the four operations of arithmetic. */
export type Expr =
  | { op: "lit"; value: string | number | boolean | null }
  | { op: "list"; items: Expr[] }
  | { op: "path"; root: Root; path: string[] }
  | { op: "not"; a: Expr }
  | { op: "and" | "or" | "in" | "contains" | Compare; a: Expr; b: Expr }
  | { op: "count" | "sum"; a: Expr }
  /** arithmetic: numbers only, and nothing where either side is not one or the divisor is 0 */
  | { op: "+" | "-" | "*" | "/"; a: Expr; b: Expr }
  /** the first of several that says something: a place read as `lat` in one kind and `latitude` in another */
  | { op: "first"; items: Expr[] }
  /** the greatest and the least of a list: of its numbers, or where it has none of its moments */
  | { op: "max" | "min"; a: Expr }
  /** the days from one moment to another, a number: how long a storm was tracked */
  | { op: "days"; a: Expr; b: Expr };

/** `set`: the state an event assigns. */
export interface SetAction { set: Record<string, SetValue>; line: number }
export type SetValue =
  | { kind: "value"; value: Value }
  /** for a set: the event's value is put in when it is out, and taken out when it is in */
  | { kind: "toggle"; expr: Expr };

/** Columns from data: a list of { head, field, format?, num?, sort?, lead?, wrap? } read when the page is
 *  drawn, so one page file can show what each kind of row holds. */
export interface ColsFrom { from: Expr }

/** A table's column: its cell is one of four kinds. */
export interface TableCol {
  /** the column is there while this is true: a value of the page, never of a row */
  when?: Expr;
  /** the column's name, said to the table (and the address's sort key) */
  key: string;
  head: Text;
  /** the row's field the cell shows; none for a cell of words (`text`) or a value worked out (`value`) */
  field: string[];
  /** the cell's words, with the row's values in them: "{$item.as_org} AS{$item.asn}" */
  text?: Text;
  /** a value worked out from the row, shown through the column's formatters and what the column sorts by */
  value?: Expr;
  /** what the cell says where its value is empty: page words, "unknown" */
  none?: Text;
  /** the cell is a button: what a press on it sets, with the row's own values */
  press?: SetAction;
  /** the fields it shows in its place where that one is empty, in order (v0.3.275: a slot with no name shows its id,
   *  not its address) */
  or?: string[][];
  cell:
    | { kind: "field" }
    | { kind: "format"; formats: Format[] }
    /** words and links the row holds: a list of words and { text, href }, with `between` between them */
    | { kind: "parts"; hosts: string[]; between: string }
    | { kind: "link"; to: Text; formats: Format[] }
    /** an outside link from a value of the row: the one place a link's address is not written by the page
     *  file. The page file writes the hosts it may point to, and the kit links the value only when it is an https
     *  address of exactly one of them; anything else is the cell's words. */
    | { kind: "outside"; from: string[]; hosts: string[]; formats: Format[] }
    | { kind: "tag"; tones: Record<string, string>; else: string; words: Record<string, string> };
  num: boolean;
  wrap: boolean;
  sort: boolean;
  lead: boolean;
}
