// The widget registry's own words (the app language v0, docs/app-language.md). One entry a widget says what a page
// file may say of it: its props and their types, which props take a binding, its events and what each gives, and
// whether it holds blocks or words. `kit gen` reads nothing else about a widget; test/registry.test.ts holds every
// entry to the widget's own TypeScript props, so the two cannot drift apart.

/** A prop's type, as a page file may write it. */
export type PropType =
  /** words a reader reads: said in the reader's language where the app's copy has them */
  | "text"
  /** a name that is not words to translate: an id, a kind, a date, a hash */
  | "name"
  | "number"
  /** true or false */
  | "flag"
  /** words that may hold a link (a {value|link}): what React draws */
  | "node"
  /** an address a reader may be sent to: one in this site, or an http, https or mailto one */
  | "address"
  /** one of these words; `fallback` is what a bound value outside them becomes (the first when left out) */
  | { oneOf: readonly string[]; fallback?: string }
  | { list: PropType }
  | { record: Readonly<Record<string, PropSpec>> }
  /** two words: a unit, one and many (["event", "events"]) */
  | "pair"
  /** two numbers: where a map opens, [lon, lat] */
  | "number-pair"
  /** a number or words: a value a widget takes either way */
  | "value"
  /** a number or words, where words the page file writes are the page's own, said in the reader's language: a
   *  sheet's value ("side by side", "{$data.jump.frames} frames") */
  | "said"
  /** a moment or a place on a scale: a date as words, or a number */
  | "moment"
  /** a value of the page's, whole and as it is: the widget reads it itself and says what it cannot use.
   *  A page file binds it and never writes it out: a model's description */
  | "data"
  /** an address on the app's own API, from "/", each value in it written as one part of the path: the
   *  widget reads there itself. The page file writes how it begins */
  | "own-path"
  /** a map keyed by name, each entry of this type: a graph's types by their names */
  | { map: PropType };

export interface PropSpec {
  type: PropType;
  required?: boolean;
  /** the prop takes a binding ($data, $state, $item, $param) or text with {values} in it; a prop without it takes
   *  only what is written in the page file */
  bind?: boolean;
  /** the widget's own prop, where its name differs */
  to?: string;
  /** a number that may be missing stays missing (null), where the widget draws a gap for it: without
   *  this a missing number is 0, which a chart would draw as a reading */
  nullable?: boolean;
  /** a list of numbers whose missing readings stay missing (null), each a gap where the widget draws one (v0.3.324:
   *  Lines' values). Without it a missing reading in the list is 0; `nullable` on a list is that the list itself may
   *  be missing */
  gaps?: boolean;
  /** in a row: a row that lacks this number is left out, where 0 would be a wrong place (a point's lon and lat); or
   * that lacks this name (a point's id), where an empty one would name nothing; or whose list holds nothing
   * (an area's rings) */
  must?: boolean;
  /** the compiler makes the widget's prop from this one (a table's columns, a page of rows): the widget's own type
   *  for it, as TypeScript writes it, which the test holds too */
  made?: string;
}

export interface EventSpec {
  /** the widget's own prop: "onToggle" */
  prop: string;
  /** what the event carries as $event; a record's fields are read as $event.id (a map's point pressed) */
  gives: "text" | "number" | "nothing" | "record";
  /** for an event the compiler raises from another of the widget's props (a table's page and sort) */
  made?: boolean;
  /** the widget cannot be drawn without a handler for it: a page that names the widget must set it */
  required?: boolean;
}

export interface WidgetEntry {
  /** the name a page file writes */
  name: string;
  /** the module, under @tinymachines/kit/: "components/Stat" */
  from: string;
  /** the component's name in that module */
  export: string;
  /** what it is, in a line: said when a page file names a widget the registry lacks */
  what: string;
  props: Readonly<Record<string, PropSpec>>;
  events: Readonly<Record<string, EventSpec>>;
  /** what stands inside it: blocks (`children:`, a container) or words (`text:`); none when left out */
  children?: { as: "blocks" | "text"; required: boolean; only?: readonly string[] };
  /** props a page file always gives, whatever it says (Markdown's safe mode) */
  fixed?: Readonly<Record<string, string | number | boolean>>;
  /** the widget's props a page file cannot say, each because data cannot say it (a function) or v0 leaves it out */
  left: readonly string[];
}
