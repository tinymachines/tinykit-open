// The props reference of docs/app-language.md, written from the widget registry (src/registry), so the doc says what
// `kit gen` holds a page to and cannot say otherwise: test/pagelang-doc.test.ts fails when the doc's reference is not
// this text. QA-4 needed two faults to learn that Filter needs a label and Table a key; they are in a table now.
//   bun bin/pagelang/reference.ts      prints it, to paste between the doc's two markers
import { WIDGETS, type PropType, type WidgetEntry } from "../../src/registry/index";

const kind = (t: PropType): string =>
  typeof t === "string" ? ({ text: "words", name: "a name", number: "a number", flag: "true or false", node: "words, which may hold a link", address: "an address", pair: "two words, one and many", "number-pair": "two numbers", value: "a number or words", said: "a number or words", moment: "a date as words, or a number", data: "a value of the page's, whole", "own-path": "an address on the app's own API, from \"/\"" } as const)[t]
  : "oneOf" in t ? `one of ${t.oneOf.join(", ")}`
  : "map" in t ? `a map keyed by name, each ${kind(t.map)}`
  : "list" in t ? (typeof t.list !== "string" && "record" in t.list ? `a list of maps: ${fields(t.list.record)}` : `a list of ${t.list === "name" ? "names" : t.list === "number" ? "numbers" : "words"}`)
  : `a map: ${fields(t.record)}`;
/** a row's fields, with "?" where the widget can do without one, and what is inside a field that is a list of rows */
const fields = (r: Readonly<Record<string, { type: PropType; required?: boolean }>>): string => Object.entries(r).map(([k, f]) => `${k}${f.required ? "" : "?"}${typeof f.type !== "string" && "list" in f.type ? (typeof f.type.list !== "string" && "record" in f.type.list ? ` (a list of maps: ${fields(f.type.list.record)})` : ` (a list of ${f.type.list === "number" ? "numbers" : "words"})`) : ""}`).join(", ");

function widget(w: WidgetEntry): string {
  const lines = [`### ${w.name}`, "", `${w.what[0]!.toUpperCase()}${w.what.slice(1)}. \`components/${w.from.replace(/^components\//, "")}\`.`, ""];
  const special: Record<string, Record<string, string>> = {
    Table: { rows: "the rows: a binding to a list, or `{ each, where, sort, limit }`; or a paged api source whole (`$data.roster`), which makes it a server-paged table", sortable: "with a paged source: the keys the server sorts by, from the answer; only those columns' heads sort", key: "the field that tells the rows apart, or several together (`[card, says]`)", cols: "a list of columns (above)", per: "rows a page (25 unless said); needs `page`", page: "the state that keeps the page", sort: "the state that keeps the order" },
    Paging: { of: "the list it counts: a binding, or `{ each, where }`", shown: "the state that keeps how many are shown", step: "how many more a press shows (25 unless said)" },
  };
  lines.push("| Prop | It is | Needed | Takes a binding |", "|---|---|---|---|");
  for (const [k, p] of Object.entries(w.props)) lines.push(`| \`${k}\` | ${special[w.name]?.[k] ?? kind(p.type)} | ${p.required ? "yes" : "no"} | ${p.bind ? "yes" : "no"} |`);
  if (w.children) lines.push(`| \`${w.children.as === "blocks" ? "children" : "text"}\` | ${w.children.as === "blocks" ? `the blocks inside it${w.children.only ? ` (only ${w.children.only.join(", ")})` : ""}` : "its words, which may hold a link"} | ${w.children.required ? "yes" : "no"} | ${w.children.as === "blocks" ? "" : "yes"} |`);
  const ev = Object.entries(w.events);
  lines.push("", ev.length ? `Events, under \`on:\`: ${ev.map(([k, e]) => `\`${k}\` (${e.gives === "nothing" ? "carries nothing" : `\`$event\` is ${e.gives === "number" ? "a number" : e.gives === "record" ? "a record: one field of it is read, `$event.id`" : "words"}`}${e.required || w.name === "Paging" ? ", needed" : w.name === "Table" ? `, needed with \`${k}\`` : ""})`).join(", ")}.` : "No events.");
  return lines.join("\n");
}

export function reference(): string { return WIDGETS.map(widget).join("\n\n") + "\n"; }

if (import.meta.main) process.stdout.write(reference());
