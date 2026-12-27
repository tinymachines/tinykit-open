// `kit pick`: the best widget for what a page shows, looked up, not chosen by taste. A table lookup over the widget index (src/registry/pick.ts) and the shapes
// (src/registry/shapes.ts), with no model and nothing read from the network: the same question gives the same bytes.
//
//   kit pick <shape>                     the widgets for that shape, best first: each one's data contract, its footprint
//                                        on a phone, its limits and when to pick it
//   kit pick <shape> --count N           ranked for N items: one that crowds past N, or pays only from more, goes after
//   kit pick <shape> --fields a,b,c      ranked for data with fields of those kinds (kit pick --list names them): one
//                                        that needs a kind the data lacks goes after, and of the rest, the one that
//                                        shows more of the data's fields goes first
//   kit pick --list                      the shapes, the field kinds and the footprints
//   ... --json                           the same as JSON, for an agent
//
// Also here: the primer's widget table and which-one lines, written from the index (bun bin/pick.ts --write-primer;
// test/primer.test.ts fails when docs/app-language-primer.md differs), and kit check's note on a page file that uses a
// widget the index ranks below another for the same data (pickNotes). The note never fails a check.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PageFault } from "./pagelang/fault";
import { pageFiles } from "./pagelang/gen";
import { readPage } from "./pagelang/read";
import { WIDGETS } from "../src/registry/index";
import { PICKS, type FieldSpec, type PickEntry } from "../src/registry/pick";
import { FIELD_KINDS, FOOTPRINTS, SHAPES, type FieldKind, type Footprint, type Shape } from "../src/registry/shapes";
import type { Block, Value, WidgetBlock } from "../src/types/page";

export interface Ask { count?: number; fields?: readonly string[] }
/** one widget of an answer */
export interface Picked {
  name: string;
  rank: number;
  /** it suits the count and the fields asked about (with neither asked, every widget does) */
  fits: boolean;
  /** why it does not fit, each in a few words */
  why: string[];
  footprint: Footprint;
  most?: number;
  least?: number;
  of?: string;
  /** the fields it reads: where each sits in its props, and what it holds */
  data: { holds?: string; fields: Record<string, FieldSpec>; shows?: FieldKind[] };
  /** how many of the fields asked about it shows */
  shows: number;
  when: string;
  from: string;
}
export interface Answer { shape: Shape; ask: { count: number | null; fields: FieldKind[] }; widgets: Picked[] }

const KINDS = Object.keys(FIELD_KINDS) as FieldKind[];
const ORDER = new Map(WIDGETS.map((w, i) => [w.name, i]));
const FROM = new Map(WIDGETS.map((w) => [w.name, w.from]));

/** a field spec's kinds, and whether it is needed */
export function specOf(spec: FieldSpec): { kinds: FieldKind[]; need: boolean } {
  const need = spec.endsWith("!");
  return { kinds: spec.replace(/!$/, "").split("|") as FieldKind[], need };
}
/** a widget's own fields, or those of the child widget it holds a row */
export function fieldsOf(e: PickEntry): Record<string, FieldSpec> {
  return { ...(e.data.holds ? PICKS[e.data.holds]?.data.fields ?? {} : e.data.fields ?? {}) };
}
/** every kind a widget can show, in the field kinds' order */
export function showsOf(e: PickEntry): FieldKind[] {
  const all = new Set<FieldKind>(e.data.shows ?? []);
  for (const s of Object.values(fieldsOf(e))) for (const k of specOf(s).kinds) all.add(k);
  return KINDS.filter((k) => all.has(k));
}

export class PickFault extends Error {}

/** The answer for a shape: every widget the index ranks for it, best first for what is asked. */
export function pick(shapeId: string, ask: Ask = {}): Answer {
  const shape = SHAPES.find((s) => s.id === shapeId);
  if (!shape) throw new PickFault(`no shape "${shapeId}": the shapes are ${SHAPES.map((s) => s.id).join(", ")} (kit pick --list says what each is)`);
  const count = ask.count ?? null;
  if (count !== null && (!Number.isInteger(count) || count < 0)) throw new PickFault(`--count takes a whole number, 0 or more, not "${String(ask.count)}"`);
  const wrong = (ask.fields ?? []).filter((f) => !KINDS.includes(f as FieldKind));
  if (wrong.length) throw new PickFault(`no field kind "${wrong.join(", ")}": --fields takes ${KINDS.join(", ")} (what each field of the data holds, not its name)`);
  const fields = KINDS.filter((k) => (ask.fields ?? []).includes(k));
  const asked = new Set<FieldKind>(fields);
  const rows: (Picked & { order: number })[] = [];
  for (const [name, e] of Object.entries(PICKS)) {
    const fit = e.fits.find(([s]) => s === shape.id);
    if (!fit) continue;
    const why: string[] = [];
    if (count !== null && e.most !== undefined && count > e.most) why.push(`crowds past ${e.most}${e.of ? ` ${e.of}` : ""}`);
    if (count !== null && e.least !== undefined && count < e.least) why.push(`pays from ${e.least}${e.of ? ` ${e.of}` : ""}`);
    const own = fieldsOf(e);
    if (fields.length) {
      const lacks = new Set<string>();
      for (const s of Object.values(own)) { const { kinds, need } = specOf(s); if (need && !kinds.some((k) => asked.has(k))) lacks.add(kinds.join(" or ")); }
      if (lacks.size) why.push(`needs ${[...lacks].join(", ")}`);
    }
    const shows = showsOf(e).filter((k) => asked.has(k)).length;
    rows.push({
      name, rank: fit[1], fits: why.length === 0, why, footprint: e.footprint, ...(e.most !== undefined ? { most: e.most } : {}), ...(e.least !== undefined ? { least: e.least } : {}), ...(e.of ? { of: e.of } : {}),
      data: { ...(e.data.holds ? { holds: e.data.holds } : {}), fields: own, ...(e.data.shows ? { shows: [...e.data.shows] } : {}) }, shows, when: e.when, from: FROM.get(name) ?? "", order: ORDER.get(name) ?? 0,
    });
  }
  rows.sort((a, b) => (+!a.fits - +!b.fits) || (b.shows - a.shows) || (a.rank - b.rank) || (a.order - b.order));
  return { shape, ask: { count, fields }, widgets: rows.map((r) => { const { order, ...rest } = r; void order; return rest; }) };
}

// ---------------------------------------------------------------- what kit pick prints

const FOOT: Record<Footprint, string> = { compact: "a line or two on a phone", half: "half a phone's screen", whole: "a phone's whole screen" };
const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;

/** a widget's data in a line: "items[].when time!, items[].title title!" */
export function dataLine(p: Pick<Picked, "data">): string {
  const f = Object.entries(p.data.fields).map(([k, s]) => `${k} ${s}`).join(", ");
  // It read "an Item an item:"; a holder's data is one child for each item, with that child's fields
  if (p.data.holds) return `${/^[AEIOU]/.test(p.data.holds) ? "an" : "a"} ${p.data.holds} for each item, with: ${f}`;
  if (p.data.shows) return `rows[], a column a field, each one of: ${p.data.shows.join(", ")}`;
  return f || "blocks only (it holds what the page puts in it)";
}

export function answerText(a: Answer): string {
  const out = [`kit pick ${a.shape.id}: ${a.shape.says}`];
  const asked = [a.ask.count !== null ? `${a.ask.count} item${a.ask.count === 1 ? "" : "s"}` : "", a.ask.fields.length ? `fields of ${a.ask.fields.join(", ")}` : ""].filter(Boolean);
  if (asked.length) out.push(`for ${asked.join(", with ")}`);
  out.push("");
  a.widgets.forEach((p, i) => {
    const limits = [p.most !== undefined ? `up to ${p.most}${p.of ? ` ${p.of}` : ""}` : "", p.least !== undefined ? `from ${p.least}${p.of ? ` ${p.of}` : ""}` : ""].filter(Boolean).join(", ");
    out.push(`${i + 1}. ${p.name}  (${p.from}; ${ordinal(p.rank)} for this shape)`);
    out.push(`   ${p.when}`);
    out.push(`   data: ${dataLine(p)}`);
    out.push(`   takes ${FOOT[p.footprint]}${limits ? `; ${limits}` : ""}`);
    if (!p.fits) out.push(`   does not fit: ${p.why.join("; ")}`);
  });
  out.push("", "A kind with ! after it is needed. The shapes and the field kinds: kit pick --list.");
  return out.join("\n") + "\n";
}

export function listText(): string {
  const w = Math.max(...SHAPES.map((s) => s.id.length));
  return [
    "kit pick <shape> [--count N] [--fields a,b,c] [--json]: the shapes of content, and the widgets for each",
    "",
    ...SHAPES.map((s) => `  ${s.id.padEnd(w)}  ${s.says}`),
    "",
    "Field kinds, for --fields (what a field of the data holds, not its name):",
    ...KINDS.map((k) => `  ${k.padEnd(w)}  ${FIELD_KINDS[k]}`),
    "",
    "Footprints on a phone:",
    ...(Object.keys(FOOTPRINTS) as Footprint[]).map((k) => `  ${k.padEnd(w)}  ${FOOTPRINTS[k]}`),
  ].join("\n") + "\n";
}

const json = (v: unknown) => JSON.stringify(v, null, 2) + "\n";
export const listJson = () => json({ shapes: SHAPES, fieldKinds: FIELD_KINDS, footprints: FOOTPRINTS });
export const answerJson = (a: Answer) => json(a);

// ---------------------------------------------------------------- the primer's table and which-one lines

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const ranked = (id: string) => pick(id).widgets.map((w) => w.name);
/** where each block starts: its marker's first words, which a primer without the block yet has too */
const TABLE_KEY = "<!-- kit pick: the widget table", WHICH_KEY = "<!-- kit pick: the which-one lines";
export const TABLE_BEGIN = "<!-- kit pick: the widget table, written from src/registry/pick.ts by bun bin/pick.ts --write-primer; do not edit it here -->";
export const WHICH_BEGIN = "<!-- kit pick: the which-one lines, written from src/registry/shapes.ts by bun bin/pick.ts --write-primer; do not edit them here -->";
export const BLOCK_END = "<!-- kit pick: end -->";

export function primerTable(): string {
  return [TABLE_BEGIN, "", "| Need | Widget, best first |", "|---|---|",
    ...SHAPES.map((s) => `| ${cap(s.says)} (\`${s.id}\`) | ${ranked(s.id).map((n) => `\`${n}\``).join(", ")} |`), "", BLOCK_END].join("\n");
}
export function primerWhich(): string {
  return [WHICH_BEGIN, "", ...SHAPES.filter((s) => s.which).map((s) => `- **${cap(s.says)}** (\`kit pick ${s.id}\`): ${s.which}`), "", BLOCK_END].join("\n");
}
/** the primer with both blocks written in where its markers are */
export function primerWith(doc: string): string {
  const put = (text: string, begin: string, block: string) => {
    const a = text.indexOf(begin), b = a < 0 ? -1 : text.indexOf(BLOCK_END, a);
    if (a < 0 || b < 0) throw new PickFault(`docs/app-language-primer.md has no "${begin.slice(0, 40)}..." block to write`);
    return text.slice(0, a) + block + text.slice(b + BLOCK_END.length);
  };
  return put(put(doc, TABLE_KEY, primerTable()), WHICH_KEY, primerWhich());
}

// ---------------------------------------------------------------- kit check's note

/** what a widget in a page file shows, where the file says enough to tell: its shape, how many, which kinds of field */
interface Read { shape: string; count?: number; fields?: FieldKind[]; says: string }
const listLen = (v: Value | undefined) => (v?.kind === "list" ? v.items.length : undefined);
const recordHas = (v: Value | undefined, key: string) => v?.kind === "list" && v.items.some((i) => i.kind === "record" && key in i.fields);
const childrenOf = (b: WidgetBlock, name: string) => (b.children && b.children.every((c) => c.kind === "widget" && c.widget === name) ? b.children.length : undefined);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** the readings the note takes, each from what a page file writes out (a bound list says nothing of its length) */
const READS: Record<string, (b: WidgetBlock) => Read | null> = {
  Table: (b) => { const c = b.props.cols; return c?.kind === "cols" && c.cols.length === 2 && c.cols.every((x) => !("from" in x) && !x.when) ? { shape: "key-values", says: "a Table of two columns" } : null; },
  Seg: (b) => { const n = listLen(b.props.options); return n === undefined ? null : { shape: "choose-one", count: n, fields: ["id", "title"], says: `a Seg of ${plural(n, "choice", "choices")}` }; },
  PillsOne: (b) => { const n = listLen(b.props.items); return n === undefined ? null : { shape: "choose-one", count: n, fields: recordHas(b.props.items, "n") ? ["id", "title", "number"] : ["id", "title"], says: `a PillsOne of ${plural(n, "choice", "choices")}${recordHas(b.props.items, "n") ? " with counts" : ""}` }; },
  Tiles: (b) => { const n = listLen(b.props.options); return n === undefined ? null : { shape: "choose-one", count: n, says: `Tiles of ${plural(n, "choice", "choices")}` }; },
  TilesMany: (b) => { const n = listLen(b.props.options); return n === undefined ? null : { shape: "choose-many", count: n, says: `TilesMany of ${plural(n, "choice", "choices")}` }; },
  Pills: (b) => { const n = listLen(b.props.items); return n === undefined ? null : { shape: "choose-many", count: n, fields: ["id", "title", "number"], says: `Pills of ${plural(n, "choice", "choices")}` }; },
  Stats: (b) => { const n = childrenOf(b, "Stat"); return n === undefined ? null : { shape: "headline-numbers", count: n, says: `Stats of ${plural(n, "number", "numbers")}` }; },
};
/** the widgets the note can read */
export const NOTE_READS = Object.keys(READS);

function* widgets(blocks: readonly Block[]): Generator<WidgetBlock> {
  for (const b of blocks) {
    if (b.kind === "widget") { yield b; if (b.children) yield* widgets(b.children); }
    else if ("blocks" in b) yield* widgets(b.blocks);
  }
}

/** One note a widget whose index rank, for what the page file says it shows, is below another's that fits: never a
 * failure. `read`: how many widgets the note could read. A page file that
 *  does not compile is the gen step's to say, and is passed over here. */
export function pickNotes(root: string): { notes: string[]; read: number; files: number } {
  const notes: string[] = [];
  let read = 0, files = 0;
  for (const s of pageFiles(root)) {
    let page;
    try { page = readPage(s.text, s.file, s.name); } catch (e) { if (e instanceof PageFault) continue; throw e; }
    files++;
    for (const b of widgets(page.layout)) {
      const r = READS[b.widget]?.(b);
      if (!r) continue;
      read++;
      const a = pick(r.shape, { ...(r.count !== undefined ? { count: r.count } : {}), ...(r.fields ? { fields: r.fields } : {}) });
      const top = a.widgets[0]!, at = a.widgets.findIndex((w) => w.name === b.widget);
      if (top.name === b.widget || !top.fits || at < 0) continue;
      const flags = [r.count !== undefined ? `--count ${r.count}` : "", r.fields ? `--fields ${r.fields.join(",")}` : ""].filter(Boolean).join(" ");
      const mine = a.widgets[at]!;
      notes.push(`note ${s.file}:${b.line}: ${r.says} shows ${a.shape.says} (${r.shape}); kit pick ${r.shape}${flags ? ` ${flags}` : ""} puts ${top.name} first and ${b.widget} ${ordinal(at + 1)}${mine.fits ? "" : ` (${mine.why.join("; ")})`}`);
    }
  }
  return { notes, read, files };
}

// ---------------------------------------------------------------- the command

/** kit pick's arguments to what it prints and its exit code */
export function pickMain(args: readonly string[]): { out: string; code: number } {
  const rest = [...args], asJson = rest.includes("--json");
  const opt = (name: string) => { const i = rest.indexOf(name); if (i < 0) return undefined; const v = rest[i + 1]; rest.splice(i, 2); return v ?? ""; };
  try {
    const count = opt("--count"), fields = opt("--fields");
    const words = rest.filter((a) => a !== "--json");
    if (words.includes("--list") || !words.length) return { out: asJson ? listJson() : listText(), code: 0 };
    if (words.includes("--primer")) return { out: `${primerTable()}\n\n${primerWhich()}\n`, code: 0 };
    if (words.length > 1 || words[0]!.startsWith("-")) throw new PickFault(`kit pick takes one shape, then --count N, --fields a,b,c or --json; it was given: ${words.join(" ")}`);
    if (count !== undefined && !/^\d+$/.test(count)) throw new PickFault(`--count takes a whole number, 0 or more, not "${count}"`);
    const a = pick(words[0]!, { ...(count !== undefined ? { count: Number(count) } : {}), ...(fields !== undefined ? { fields: fields.split(",").map((f) => f.trim()).filter(Boolean) } : {}) });
    return { out: asJson ? answerJson(a) : answerText(a), code: 0 };
  } catch (e) {
    if (e instanceof PickFault) return { out: `kit pick: ${e.message}\n`, code: 1 };
    throw e;
  }
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  if (argv[0] === "--write-primer") {
    const file = join(import.meta.dir, "..", "docs/app-language-primer.md");
    const was = readFileSync(file, "utf8"), now = primerWith(was);
    if (now !== was) writeFileSync(file, now);
    console.log(`docs/app-language-primer.md ${now === was ? "as it was" : "written"}`);
  } else {
    const r = pickMain(argv);
    process.stdout.write(r.out);
    process.exitCode = r.code;
  }
}
