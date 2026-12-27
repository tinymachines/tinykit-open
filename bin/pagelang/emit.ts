// A checked page (src/types/page.ts) written as React (the app language v0, docs/app-language.md): one component a
// page file, calling the kit's widgets by their registry entries (src/registry) and the closed functions of
// lib/pagerun.ts for everything a page can say. What a page file supplies reaches the output only as a quoted string
// (JSON.stringify), a number, true or false, or a name this file has already held to letters, digits and _: nothing of
// a page is ever written as code, and the output holds no eval, no Function and no import() at all.
import { createHash } from "node:crypto";
import { apiAddress, pagedQuery } from "../../src/lib/apiaddress";
import { literal } from "../../src/lib/slots";
import { REGISTRY, type PropSpec, type PropType } from "../../src/registry/index";
import type { ColsFrom, ApiSource, StaticSource, Block, Expr, FieldsSource, FirstSource, Format, PageFile, SeriesSource, Query, SetAction, StateDef, TableCol, Text, Value, WidgetBlock } from "../../src/types/page";

export const KIT = "@tinymachines/kit";
const q = (v: unknown) => JSON.stringify(v);
const WORD = /\p{L}{2}/u;
/** a record's fields as lib/pagerun's record() reads them: each one's kind, with "?" where the widget can do without it */
type Kind = string | { list: Kind; o?: true; n?: true; m?: true } | { record: Record<string, Kind>; o?: true } | { map: Kind; o?: true } | { own: string[]; o?: true };
/** one type as the runtime shapes it; `o`: the widget can do without it */
const kindOf = (f: PropSpec, data = false, hosts: readonly string[] | null = null): Kind => {
  const t = f.type, o = f.required ? {} : { o: true as const };
  // an address in a row from data is held to this site ("own"), and to the hosts its widget lists; in a row the page
  // file writes it was held when the page file was read
  if (t === "address" && data) return hosts ? { own: [...hosts], ...o } : `own${f.required ? "" : "?"}`;
  if (typeof t === "string") return `${t === "name" && f.must ? "text!" : t === "node" || t === "name" ? "text" : t === "number" && f.must ? "number!" : t === "number" && f.nullable ? "number~" : t === "said" ? "value" : t}${f.required ? "" : "?"}`;
  if ("oneOf" in t) return `text${f.required ? "" : "?"}`;
  // `gaps` (Lines' values): each missing reading in the list stays missing, a gap; `nullable` on a list is
  // that the list itself may be missing (StackBars' parts of a day)
  if ("list" in t) return { list: kindOf({ type: t.list, required: true, ...(f.gaps ? { nullable: true } : {}) }, data, hosts), ...o, ...(f.nullable ? { n: true as const } : {}), ...(f.must ? { m: true as const } : {}) };
  if ("map" in t) return { map: kindOf({ type: t.map, required: true }, data, hosts), ...o };
  return { record: shapeOf(t.record, data, hosts), ...o };
};
const shapeOf = (rec: Readonly<Record<string, PropSpec>>, data = false, hosts: readonly string[] | null = null): Record<string, Kind> => Object.fromEntries(Object.entries(rec).map(([k, f]) => [k, kindOf(f, data, hosts)]));
/** whether a row's type holds a row to anything (a field it must have, a number that may be missing), in itself or in
 *  the rows inside it: such rows are shaped at run time wherever they come from, a page file's own lines included */
const holds = (rec: Readonly<Record<string, PropSpec>>): boolean => Object.values(rec).some((f) => !!f.must || !!f.nullable || !!f.gaps || (typeof f.type !== "string" && "list" in f.type && typeof f.type.list !== "string" && "record" in f.type.list && holds(f.type.list.record)));
export const pascal = (name: string) => name.split("-").map((s) => s[0]!.toUpperCase() + s.slice(1)).join("");
const stateType = (d: StateDef) => (d.type === "number" ? "number" : d.type === "flag" ? "boolean" : d.type === "set" ? "string[]" : "string");
/** whether an expression reads a path that is so */
const holdsPath = (e: Expr, is: (p: Extract<Expr, { op: "path" }>) => boolean): boolean => (e.op === "path" ? is(e) : e.op === "lit" ? false : e.op === "list" || e.op === "first" ? e.items.some((x) => holdsPath(x, is)) : "b" in e ? holdsPath(e.a, is) || holdsPath(e.b, is) : holdsPath(e.a, is));
/** whether a set gives a state what its event carries */
const carries = (v: Value): boolean => { const ev = (e: Expr) => holdsPath(e, (p) => p.root === "event"); return v.kind === "expr" ? ev(v.expr) : v.kind === "text" ? v.parts.some((x) => typeof x !== "string" && ev(x.expr)) : false; };

class Out {
  /** module -> the names taken from it */
  imports = new Map<string, Set<string>>();
  words = new Map<string, string>();
  used = { state: false, set: false, params: false, fragment: false, data: new Set<string>(),
    /** the page says how long ago something was: it is drawn again on the kit's clock (R.useClock) */
    clock: false,
    /** the api sources whose read time the page says ($read.name): each re-read is stamped, even of the same answer */
    read: new Set<string>() };
  /** how the page reads each api source: whole as a list (an each, a list prop, a table's rows), or by its
   *  fields; and whether every block that reads it as a list has words of its own for none */
  reads = { lists: new Set<string>(), maps: new Set<string>(), bare: new Set<string>(), inside: new Map<string, Map<string, boolean>>(), fields: new Map<string, Set<string>>() };
  /** the lists inside sources read as maps that the block being written reads with no words of its own for none
   * by source: a widget whose own lists are all empty is not drawn */
  blockInside = new Map<string, Set<string>>();
  /** a list read from data: marked where it is a source whole. `says`: the block has its own words for an empty list */
  listOf(e: Expr, says: boolean) {
    if (e.op !== "path" || e.root !== "data" || this.page.data[e.path[0]!]?.kind !== "api") return;
    // a list inside a source read as a map: $data.slot.series
    if (e.path.length > 1) {
      const n = e.path[0]!, ptr = `/${e.path.slice(1).map((x) => x.replace(/~/g, "~0").replace(/\//g, "~1")).join("/")}`;
      const of = this.reads.inside.get(n) ?? this.reads.inside.set(n, new Map()).get(n)!;
      of.set(ptr, (of.get(ptr) ?? true) && !says);   // bare while no block that reads it has words of its own for none
      if (!says) (this.blockInside.get(n) ?? this.blockInside.set(n, new Set()).get(n)!).add(ptr);
      return;
    }
    this.reads.lists.add(e.path[0]!);
    if (!says) this.reads.bare.add(e.path[0]!);
  }
  constructor(public page: PageFile) {}
  take(from: string, name: string) { (this.imports.get(from) ?? this.imports.set(from, new Set()).get(from)!).add(name); return name; }
  /** A key for the page's words: the page's name and the hash of the English pattern, so the same words keep their key
   *  wherever they move. Eight digits of the hash, or more where another phrase of the page already has those eight
   *  (QA-4: two phrases with one key shared an entry, and one translation, without a word). */
  key(pattern: string) {
    const h = createHash("sha256").update(pattern).digest("hex");
    for (let n = 8; n < 64; n += 8) { const k = `pg.${this.page.name}.${h.slice(0, n)}`, was = this.words.get(k); if (was === undefined || was === pattern) { this.words.set(k, pattern); return k; } }
    const k = `pg.${this.page.name}.${h}`; this.words.set(k, pattern); return k;
  }
  /** words under a key the kit already has for them (a page's title is app.pages.<path>.title wherever it is said) */
  keyed(key: string, pattern: string) { this.words.set(key, pattern); return key; }

  // -- expressions --------------------------------------------------------------------------------------------
  /** an expression as true or false: the operators that give one are not asked twice */
  bool(e: Expr): string { return ["lit", "list", "path", "count", "sum", "+", "-", "*", "/", "first", "max", "min", "days"].includes(e.op) ? `R.truthy(${this.expr(e)})` : this.expr(e); }
  expr(e: Expr): string {
    switch (e.op) {
      case "lit": return q(e.value);
      case "list": return `[${e.items.map((x) => this.expr(x)).join(", ")}]`;
      case "first": return `R.first(${e.items.map((x) => this.expr(x)).join(", ")})`;
      case "not": return this.negated(e.a);
      case "and": return `(${this.bool(e.a)} && ${this.bool(e.b)})`;
      case "or": return `(${this.bool(e.a)} || ${this.bool(e.b)})`;
      case "+": case "-": case "*": case "/": return `R.${({ "+": "add", "-": "sub", "*": "mul", "/": "div" } as const)[e.op]}(${this.expr(e.a)}, ${this.expr(e.b)})`;
      case "max": return `R.most(${this.expr(e.a)})`;
      case "min": return `R.least(${this.expr(e.a)})`;
      case "days": return `R.days(${this.expr(e.a)}, ${this.expr(e.b)})`;
      case "count": return `R.count(${this.expr(e.a)})`;
      case "sum": return `R.sum(${this.expr(e.a)})`;
      case "in": return `R.isIn(${this.expr(e.a)}, ${this.expr(e.b)})`;
      case "contains": return `R.contains(${this.expr(e.a)}, ${this.expr(e.b)})`;
      case "path": {
        if (e.root === "state") { this.used.state = true; return `state.${e.path[0]}`; }
        if (e.root === "param") { this.used.params = true; return `R.text(params[${q(e.path[0])}])`; }
        if (e.root === "lang") return this.langVar;
        if (e.root === "event") return e.path.length ? `R.get(event, ${q(e.path)})` : "event";
        if (e.root === "item") return e.path.length ? `R.get(item, ${q(e.path)})` : "item";
        // when the page itself last read the source: the read's own stamp, a moment
        if (e.root === "read") { this.used.data.add(e.path[0]!); this.used.read.add(e.path[0]!); return `api_${e.path[0]}.read`; }
        this.used.data.add(e.path[0]!);
        if (e.path.length > 1) { this.reads.maps.add(e.path[0]!); (this.reads.fields.get(e.path[0]!) ?? this.reads.fields.set(e.path[0]!, new Set()).get(e.path[0]!)!).add(`/${e.path.slice(1).map((x) => x.replace(/~/g, "~0").replace(/\//g, "~1")).join("/")}`); }
        return e.path.length > 1 ? `R.get(DATA.${e.path[0]}, ${q(e.path.slice(1))})` : `DATA.${e.path[0]}`;
      }
      default: return `R.${({ "==": "eq", "!=": "ne", "<": "lt", "<=": "le", ">": "gt", ">=": "ge" } as const)[e.op]}(${this.expr(e.a)}, ${this.expr(e.b)})`;
    }
  }
  /** A value through its formatters; the last may be a link. Where the result is words a reader reads (`wordy`), the
   *  words a formatter is given are the page's own and are said in the reader's language: plural's two words, a map's
   *  values, a link's words (QA-4: "Mostrando 2 kinds de 7"). Where it is a name (a tone, a kind), they are as written. */
  /** the hosts the widget being written lists for its addresses from data, or none */
  hosts: readonly string[] | null = null;
  /** what "$lang" is written as: the reader's language, or in a source's address the language that source is asked in */
  langVar = "R.language()";
  /** an address that is a value from data, whole: held to this site, and to the widget's listed hosts where it has any */
  fromData(raw: string): string { return this.hosts ? `R.ownOr(${raw}, ${q(this.hosts)})` : `R.ownAddr(${raw})`; }
  /** `not` carried inward. The not of a comparison is the opposite comparison, so with a side missing
   *  neither it nor its not holds: "not (n > 1)" held where n was nothing, and a rule worked out from nothing was
   *  so. The not of "and" is "or" of the nots, and the other way round. A sum alone is so when it is a number other
   *  than 0, and its not when it is 0. The not of anything else is as it was: of a value, that it is not there. */
  negated(e: Expr): string {
    switch (e.op) {
      case "not": return this.bool(e.a);
      case "and": return `(${this.negated(e.a)} || ${this.negated(e.b)})`;
      case "or": return `(${this.negated(e.a)} && ${this.negated(e.b)})`;
      case "<": case "<=": case ">": case ">=": return `R.${({ "<": "ge", "<=": "gt", ">": "le", ">=": "lt" } as const)[e.op]}(${this.expr(e.a)}, ${this.expr(e.b)})`;
      case "+": case "-": case "*": case "/": return `R.eq(${this.expr(e)}, 0)`;
      default: return `!${this.bool(e)}`;
    }
  }
  formatted(v: string, formats: Format[], wordy = true): string {
    let out = v;
    const w = (x: string) => (wordy ? this.said(x) : q(x));
    for (const f of formats) {
      if (f.name === "ago") this.used.clock = true;
      if (f.name === "map") out = `R.fmt.map(${out}, { ${Object.entries(f.table ?? {}).map(([k, x]) => `${q(k)}: ${w(x)}`).join(", ")} }${f.else !== undefined ? `, ${w(f.else)}` : ""})`;
      else if (f.name === "link") out = `R.linkOwn(${out}, ${f.args.length ? this.said(String(f.args[0])) : "undefined"})`;
      else if (f.name === "outside") out = `R.outside(${out}, ${q(f.args.map(String))}, undefined)`;
      else if (f.name === "plural") out = `R.fmt.plural(${out}, ${this.said(String(f.args[0]))}, ${this.said(String(f.args[1]))})`;
      else out = `R.fmt.${f.name}(${[out, ...f.args.map((a) => q(a))].join(", ")})`;
    }
    return out;
  }
  /** words of the page file alone: in the reader's language where the app's copy has them, else as written. They go
   *  out as a pattern (lib/slots): a brace of their own is doubled, so it is never taken for a value's place. */
  said(english: string): string { return WORD.test(english) ? `R.words(${q(this.key(literal(english)))}, ${q(literal(english))})` : q(english); }

  /** a value as words: through its formatters, or as it is */
  part(p: { expr: Expr; formats: Format[] }, wordy = true): string {
    if (p.formats.length) return this.formatted(this.expr(p.expr), p.formats, wordy);
    const e = this.expr(p.expr);
    return e.startsWith("R.text(") ? e : `R.text(${e})`;
  }
  /** text that is a name or an address, not words to translate: its parts joined as they are. In an address (`encode`)
   *  each value is written as one part of it, so a value can never add a parameter, a path or a scheme of its own. */
  plain(t: Text, encode = false): string {
    const parts = t.parts.map((p) => (typeof p === "string" ? q(p) : encode ? `encodeURIComponent(${this.part(p, false)})` : this.part(p, false)));
    return parts.length === 1 ? parts[0]! : `[${parts.join(", ")}].join("")`;
  }
  /** text as a string: words with {values} filled. `prose` writes each value so Markdown shows it and does not obey it;
   *  `R.untick` (a lede with code in it) so that a value's own backtick opens nothing. */
  text(t: Text, prose = false, untick = false): string {
    if (t.parts.every((p) => typeof p === "string")) return this.said(t.parts.join(""));
    const fills: string[] = [];
    let english = "";
    for (const p of t.parts) {
      if (typeof p === "string") { english += literal(p); continue; }
      const v = this.part(p);
      english += `{${fills.length}}`;
      fills.push(prose ? `R.proseValue(${v})` : untick ? `R.untick(${v})` : v);
    }
    if (!WORD.test(t.parts.filter((p) => typeof p === "string").join(""))) {
      // no word of the page's own around the values: the values, with whatever stands between them
      const parts = t.parts.map((p) => (typeof p === "string" ? q(p) : fills.shift()!));
      return parts.length === 1 ? parts[0]! : `[${parts.join(", ")}].join("")`;
    }
    return `R.words(${q(this.key(english))}, ${q(english)}, { ${fills.map((f, i) => `${i}: ${f}`).join(", ")} })`;
  }
  /** a page's own title or description: under the key the kit gives it (app.pages.<path>.title), with a parameter of
   *  the path where the page file put one */
  head(which: "title" | "description", t: Text): string {
    const fills: string[] = [];
    let pattern = "";
    for (const p of t.parts) {
      if (typeof p === "string") { pattern += literal(p); continue; }
      const name = (p.expr as { path: string[] }).path[0]!;
      pattern += `{${name}}`;
      fills.push(`${name}: ${this.expr(p.expr)}`);
    }
    return `R.words(${q(this.keyed(`app.pages.${this.page.page.path}.${which}`, pattern))}, ${q(pattern)}${fills.length ? `, { ${fills.join(", ")} }` : ""})`;
  }
  /** text where React draws: a string, or a fragment when a value in it is a link */
  node(t: Text): string {
    if (!t.parts.some((p) => typeof p !== "string" && p.formats.some((f) => f.name === "link" || f.name === "outside"))) return this.text(t);
    const parts = t.parts.map((p) => (typeof p === "string" ? this.said(p) : this.part(p)));
    return parts.length === 1 ? parts[0]! : `<>${parts.map((p) => `{${p}}`).join("")}</>`;
  }

  // -- values, by a prop's type -------------------------------------------------------------------------------
  query(v: Query, says = false): string {
    if (!v.entries) this.listOf(v.of, says);   // a map read as rows is a map, not a list: it is not held to be one
    const opts: string[] = [];
    if (v.where) opts.push(`where: (item) => ${this.bool(v.where)}`);
    if (v.sort) opts.push(`sort: ${q(v.sort.map((s) => [s.field, s.desc]))}`);
    if (v.limit) opts.push(`limit: R.num(${this.expr(v.limit)})`);
    if (v.thin) opts.push(`thin: R.num(${this.expr(v.thin)})`);
    // a map read as rows, one an entry
    return `R.each(${v.entries ? `R.entries(${this.expr(v.of)})` : this.expr(v.of)}${opts.length ? `, { ${opts.join(", ")} }` : ""})`;
  }
  /** a row, or a list of rows, as the page file wrote it, for the shaping to read: a value of the page's as it is (made
   *  a number here, a missing one would already be 0), anything written as its type says */
  written(v: Value, type: PropType): string {
    if (v.kind === "expr") return type === "address" ? this.fromData(this.expr(v.expr)) : this.expr(v.expr);
    if (v.kind === "record" && typeof type !== "string" && "record" in type) { const rec = type.record; return `{ ${Object.entries(v.fields).map(([k, x]) => `${k}: ${this.written(x, rec[k]?.type ?? "text")}`).join(", ")} }`; }
    if (v.kind === "list" && typeof type !== "string" && "list" in type && typeof type.list !== "string" && "record" in type.list) { const row = type.list; return `[${v.items.map((x) => this.written(x, row)).join(", ")}]`; }
    return this.value(v, type);
  }
  /** the addresses the page's widgets read at themselves, for the page table: read once a reader opens one */
  shelves: Text["parts"][] = [];
  value(v: Value, type: PropType): string {
    if (type === "own-path" && (v.kind === "text" || v.kind === "literal")) {
      const parts = v.kind === "text" ? v.parts : [String(v.value)];
      this.shelves.push(parts);
      return `[${parts.map((x) => (typeof x === "string" ? q(x) : `[${this.expr(x.expr)}]`)).join(", ")}]`;
    }
    const wordy = type === "text" || type === "node";
    // a sheet's value: words of the page file are the page's own and are translated; a number stays one
    if (type === "said" && (v.kind === "literal" || v.kind === "text")) return v.kind === "text" ? this.text(v) : typeof v.value === "string" ? this.said(v.value) : q(v.value);
    if (v.kind === "literal") return wordy && typeof v.value === "string" ? this.said(v.value) : q(v.value);
    // two numbers written out are two numbers; with a value of the page's among them they are read when the page is
    // drawn, and a value that is no number leaves the widget its own (a map with no centre given)
    if (v.kind === "list" && type === "number-pair") return v.items.every((x) => x.kind === "literal") ? `([${v.items.map((x) => this.value(x, "number")).join(", ")}] as [number, number])` : `R.numberPair([${v.items.map((x) => (x.kind === "expr" ? this.expr(x.expr) : this.value(x, "number"))).join(", ")}])`;
    // rows written in the page file whose type holds a row to something: shaped as rows from data are, so one whose place
    // is a value of the page's and is missing is left out, not pinned at 0, 0
    if (v.kind === "list" && typeof type !== "string" && "list" in type && typeof type.list !== "string" && "record" in type.list && holds(type.list.record)) return `(R.records([${v.items.map((x) => this.written(x, type.list)).join(", ")}], ${q(shapeOf(type.list.record))}) as never)`;
    if (v.kind === "list") return `[${v.items.map((x) => this.value(x, type === "pair" ? "text" : typeof type !== "string" && "list" in type ? type.list : "text")).join(", ")}]`;
    if (v.kind === "record" && typeof type !== "string" && "map" in type) { const each = type.map; return `{ ${Object.entries(v.fields).map(([k, x]) => `${q(k)}: ${this.value(x, each)}`).join(", ")} }`; }
    if (v.kind === "record") { const rec = typeof type !== "string" && "record" in type ? type.record : {}; return `{ ${Object.entries(v.fields).map(([k, x]) => `${k}: ${this.value(x, rec[k]?.type ?? "text")}`).join(", ")} }`; }
    if (v.kind === "cols") return "[]";
    if ((type === "value" || type === "moment") && v.kind === "literal") return q(v.value);
    // a list prop's each with `as`: each item made a row of the widget's, field by field; the rows then go through the
    // same shaping as rows from data, so one that lacks what it must have is left out. A field that is a value of the
    // item alone is passed as it is for that: made a number here, a missing one would already be 0
    const rowOf = v.kind === "query" && v.as && typeof type !== "string" && "list" in type && typeof type.list !== "string" && "record" in type.list ? type.list.record : null;
    const raw = v.kind === "query" ? (rowOf ? `R.rowsOf(${this.query(v)}).map((item) => ({ ${Object.entries(v.as!).map(([k, x]) => `${k}: ${x.kind === "expr" ? (rowOf[k]!.type === "address" ? this.fromData(this.expr(x.expr)) : this.expr(x.expr)) : this.value(x, rowOf[k]!.type)}`).join(", ")} }))` : this.query(v)) : v.kind === "expr" ? this.expr(v.expr) : type === "node" ? this.node(v) : wordy ? this.text(v) : this.plain(v, type === "address");
    if (v.kind === "text" && (wordy || type === "name")) return raw;
    if (v.kind === "expr" && raw.startsWith("R.text(") && (wordy || type === "name")) return raw;
    if (typeof type === "string") {
      switch (type) {
        case "number": return `R.num(${raw})`;
        case "flag": return v.kind === "expr" ? this.bool(v.expr) : `R.truthy(${raw})`;
        // an address that is a value of the page's, whole, is held to this site; one the page file began was held when it was
        // read
        case "address": return v.kind === "expr" ? this.fromData(raw) : `R.address(${raw})`;
        case "pair": return `(R.list(${raw}).map(R.text) as [string, string])`;
        case "number-pair": return `R.numberPair(${raw})`;
        case "value": case "said": case "moment": return `R.value(${raw})`;
        case "data": return raw;
        default: return `R.text(${raw})`;
      }
    }
    if ("oneOf" in type) return `R.oneOf(${raw}, ${q(type.oneOf)} as const, ${q(type.fallback ?? type.oneOf[0])})`;
    if ("list" in type) {
      if (v.kind === "expr") this.listOf(v.expr, false);
      if (type.list === "text" || type.list === "name") return `R.list(${raw}).map(R.text)`;
      if (type.list === "number") return `R.list(${raw}).map((x) => R.num(x))`;
      // rows a widget reads fields of: what is not a row left out, each field made what the widget needs (R.records)
      // rows the page file makes field by field (`as`) were held as they were written; rows that are data's own are
      // held here, an address among them to this site
      return typeof type.list !== "string" && "record" in type.list ? `(R.records(${raw}, ${q(shapeOf(type.list.record, !(v.kind === "query" && !!v.as), this.hosts))}) as never)` : `(R.list(${raw}) as never)`;
    }
    if ("map" in type) return `(R.mapOf(${raw}, ${q(kindOf({ type: type.map, required: true }))}) as never)`;
    return `(R.record(${raw}, ${q(shapeOf(type.record, v.kind === "expr", this.hosts))}) as never)`;
  }

  // -- events -------------------------------------------------------------------------------------------------
  /** the states a reader narrows by: given what a filter's, a row of toggles' or a choice's own event carries;
   *  and those given by picking a thing (a map's, a plot's, a graph's point) */
  narrows = new Set<string>(); picks = new Set<string>();
  handler(a: SetAction, gives: "text" | "number" | "nothing" | "record"): string {
    this.used.set = true;
    const fields = Object.entries(a.set).map(([n, v]) => {
      const def = this.page.state[n]!;
      if (gives === "record") this.picks.add(n);
      else if (gives === "text" && (v.kind === "toggle" || carries(v.value))) this.narrows.add(n);
      if (v.kind === "toggle") { this.used.state = true; return `${n}: R.toggled(state.${n}, ${this.expr(v.expr)})`; }
      const type: PropType = def.type === "number" ? "number" : def.type === "flag" ? "flag" : def.type === "set" ? { list: "name" } : "name";
      return `${n}: ${this.value(v.value, type)}`;
    });
    const body = `set({ ${fields.join(", ")} })`;
    return gives === "nothing" || !/\bevent\b/.test(fields.join(" ")) ? `() => ${body}` : `(event: ${gives === "number" ? "number" : gives === "record" ? "unknown" : "string"}) => ${body}`;
  }

  // -- blocks -------------------------------------------------------------------------------------------------
  blocks(bs: Block[], pad: string): string { return bs.map((b) => this.block(b, pad)).join("\n"); }
  block(b: Block, pad: string): string {
    const inner = pad + "  ";
    switch (b.kind) {
      case "prose": return `${pad}<${this.take(`${KIT}/components/Markdown`, "Markdown")} md={${this.text(b.text, true)}} safe />`;
      case "when": this.used.fragment = true; return `${pad}{${this.bool(b.test)} ? (\n${inner}<Fragment>\n${this.blocks(b.blocks, inner + "  ")}\n${inner}</Fragment>\n${pad}) : null}`;
      case "each": {
        this.used.fragment = true;
        const rows = this.query(b, !!b.empty), key = b.key ? q([b.key]) : "null";
        const body = `(item, i) => (\n${inner}<Fragment key={R.keyOf(item, ${key}, i)}>\n${this.blocks(b.blocks, inner + "  ")}\n${inner}</Fragment>\n${pad})`;
        return b.empty
          ? `${pad}{((rows: unknown[]) => (rows.length ? rows.map(${body}) : <p className="note">{${this.text(b.empty)}}</p>))(${rows})}`
          : `${pad}{${rows}.map(${body})}`;
      }
      case "widget": return this.widget(b, pad);
      default: {
        const [tag, cls] = ({ section: ["section", ""], panel: ["section", "panel"], split: ["div", "pg-split"], stack: ["div", "pg-stack"], row: ["div", "pg-row"], rail: ["aside", "pg-rail"] } as const)[b.kind];
        const attrs = `${cls ? ` className=${q(cls)}` : ""}${b.id ? ` id=${q(b.id)}` : ""}`;
        const title = b.title ? `${inner}<h2>{${this.text(b.title)}}</h2>\n` : "";
        return `${pad}<${tag}${attrs}>\n${title}${this.blocks(b.blocks, inner)}\n${pad}</${tag}>`;
      }
    }
  }
  widget(b: WidgetBlock, pad: string): string {
    const w = REGISTRY.get(b.widget)!, C = this.take(`${KIT}/${w.from}`, w.export);
    if (w.name === "Table") return this.table(b, pad);
    if (w.name === "Paging") {
      const p = b.props, u = p.unit ? ` unit={${this.value(p.unit, "pair")}}` : "";
      const of = p.of!.kind === "query" ? this.query(p.of) : `R.list(${this.expr((p.of as { kind: "expr"; expr: Expr }).expr)})`;
      return `${pad}<${C} p={R.pagedLine(${of}.length, ${this.value(p.shown!, "number")}, ${p.step ? this.value(p.step, "number") : "25"}, ${this.handler(b.on.shown!, "number")})}${u} />`;
    }
    const attrs: string[] = [];
    this.hosts = b.outside ?? null;   // this widget's own list, or none: never the widget's before it
    // an address a widget needs (PageWindow's src) that a value has a part in may come out as no address (one a reader
    // may not be sent to): it is then empty, which the widget draws as nothing to open
    for (const [k, v] of Object.entries(b.props)) { if (k === "text") continue; const spec: PropSpec = w.props[k]!; const got = this.value(v, spec.type); attrs.push(`${spec.to ?? k}={${spec.type === "address" && spec.required && v.kind !== "literal" ? `${got} ?? ""` : got}}`); }
    // Markdown whose words are, or hold, a value from data: its links are held to this site and to the hosts the page
    // file lists. Markdown the page file wrote whole links as it says.
    if (w.name === "Markdown" && b.props.md && b.props.md.kind !== "literal") attrs.push("fromData={true}");
    for (const [k, v] of Object.entries(w.fixed ?? {})) attrs.push(`${k}={${q(v)}}`);
    for (const [ev, a] of Object.entries(b.on)) attrs.push(`${w.events[ev]!.prop}={${this.handler(a, w.events[ev]!.gives)}}`);
    const open = `${pad}<${C}${attrs.map((a) => ` ${a}`).join("")}`;
    if (b.props.text) return `${open}>{${this.node(b.props.text as Text)}}</${C}>`;
    if (b.children) return `${open}>\n${this.blocks(b.children, pad + "  ")}\n${pad}</${C}>`;
    return `${open} />`;
  }
  cell(c: TableCol): string {
    // what the cell says where its value is empty: the page's words in place of a blank
    if (c.none) {
      const v = c.text ? `R.anySaid([${c.text.parts.flatMap((x) => (typeof x === "string" ? [] : [this.expr(x.expr)])).join(", ")}])` : `!R.isNone(${this.cellValue(c)})`;
      return `(${v} ? ${this.cellPressed(c)} : ${this.text(c.none)})`;
    }
    return this.cellPressed(c);
  }
  /** the cell as a button, where the page file gives it a press */
  cellPressed(c: TableCol): string { return c.press ? `R.pressed(${this.cellOwn(c)}, ${this.handler(c.press, "nothing")})` : this.cellOwn(c); }
  /** the value a cell shows (a value worked out from the row, or the field and those in its place) */
  cellValue(c: TableCol): string {
    if (c.value) return this.expr(c.value);
    return c.or ? `R.firstOf(R.get(item, ${q(c.field)}), ${c.or.map((f) => `R.get(item, ${q(f)})`).join(", ")})` : `R.get(item, ${q(c.field)})`;
  }
  cellOwn(c: TableCol): string {
    // words with the row's values in them
    if (c.text) return this.node(c.text);
    // the field, or the first that says something of those shown in its place
    const v = c.value ? this.expr(c.value) : c.or ? `R.firstOf(R.get(item, ${q(c.field)}), ${c.or.map((f) => `R.get(item, ${q(f)})`).join(", ")})` : `R.get(item, ${q(c.field)})`;
    if (c.cell.kind === "field") return `R.text(${v})`;
    if (c.cell.kind === "format") return this.formatted(v, c.cell.formats);
    // an outside link: the value is held to the listed hosts when it is drawn, and is the cell's words alone where it is
    // not an https address of exactly one of them
    if (c.cell.kind === "parts") return `R.parts(${v}, ${q(c.cell.hosts)}, ${q(c.cell.between)})`;
    if (c.cell.kind === "outside") return `R.outside(R.get(item, ${q(c.cell.from)}), ${q(c.cell.hosts)}, ${c.cell.formats.length ? this.formatted(v, c.cell.formats) : `R.text(${v})`})`;
    if (c.cell.kind === "link") {
      // an address with a value missing is no address: a row with no id linked to "/dex/eq/", an address with nothing after
      // the slash. Its words are shown alone.
      const said = c.cell.formats.length ? this.formatted(v, c.cell.formats) : `R.text(${v})`, vals = c.cell.to.parts.flatMap((x) => (typeof x === "string" ? [] : [this.expr(x.expr)]));
      const link = `R.link(${this.plain(c.cell.to, true)}, ${said})`;
      return vals.length ? `(R.allSaid([${vals.join(", ")}]) ? ${link} : ${said})` : link;
    }
    const Tag = this.take(`${KIT}/components/Tag`, "Tag"), tone = REGISTRY.get("Tag")!.props.tone!.type as { oneOf: readonly string[] };
    const said = Object.keys(c.cell.words).length ? `R.fmt.map(${v}, { ${Object.entries(c.cell.words).map(([k, w]) => `${q(k)}: ${this.said(w)}`).join(", ")} })` : `R.text(${v})`;
    return `<${Tag} tone={R.oneOf(R.fmt.map(${v}, ${q(c.cell.tones)}, ${q(c.cell.else)}), ${q(tone.oneOf)} as const, "grey")}>{${said}}</${Tag}>`;
  }
  /** the paged api source a table's rows name, when they name one whole ("rows: $data.roster") */
  pagedOf(v: Value | undefined): { name: string; src: ApiSource & { paged: NonNullable<ApiSource["paged"]> } } | null {
    if (v?.kind !== "expr" || v.expr.op !== "path" || v.expr.root !== "data" || v.expr.path.length !== 1) return null;
    const d = this.page.data[v.expr.path[0]!];
    return d?.kind === "api" && d.paged ? { name: v.expr.path[0]!, src: d as ApiSource & { paged: NonNullable<ApiSource["paged"]> } } : null;
  }
  table(b: WidgetBlock, pad: string): string {
    const p = b.props, C = "Table", inner = pad + "  ";
    const cols = (p.cols as { kind: "cols"; cols: (TableCol | ColsFrom)[] }).cols;
    const paged = this.pagedOf(p.rows);
    // a table has words of its own for no rows ("Nothing to show." unless the page gives it others)
    if (!paged && p.rows!.kind === "expr") this.listOf(p.rows.expr, true);
    const rows = paged ? "" : p.rows!.kind === "query" ? this.query(p.rows, true) : `R.list(${this.expr((p.rows as { kind: "expr"; expr: Expr }).expr)})`;
    const held = !!paged || "page" in p || "sort" in p;
    const attrs: string[] = [];
    // only the columns the answer says it sorts by: the list is read once a draw, not once a column or the source's own:
    // the keys the server sorts by, which the address is held to as well
    const sortable = p.sortable ? this.value(p.sortable, { list: "name" }) : paged?.src.paged.sortable ? `R.list(${this.expr(paged.src.paged.sortable)}).map(R.text)` : null;
    if (paged) {
      // a list the server gives a page at a time: the page and the order are the source's states, and a press of Previous,
      // Next or a column's head sets them, which changes the address the source reads
      const g = paged.src.paged;
      this.used.data.add(paged.name); this.used.state = true; this.used.set = true;
      attrs.push(`server={A.apiPage(api_${paged.name}, { rows: ${q(g.rows)}, total: ${q(g.total)}, per: ${g.per}, page: state.${g.page}, sort: ${g.sort ? (g.sortable ? `A.sortSent(state.${g.sort}, ${this.expr(g.sortable)})` : `state.${g.sort}`) : `""`}, onPage: (page) => set({ ${g.page} }), onSort: ${g.sort ? `(sort) => set({ ${g.sort === "sort" ? "sort" : `${g.sort}: sort`}, ${g.page}: 1 })` : "() => {}"} })}`.replace(`set({ ${g.page} })`, g.page === "page" ? "set({ page })" : `set({ ${g.page}: page })`));
    } else if (held) {
      const heldPage = this.take(`${KIT}/lib/heldpage`, "heldPage");
      const fields = q(Object.fromEntries(cols.filter((c): c is TableCol => !("from" in c) && c.sort && !c.value && !c.text).map((c) => [c.key, c.field])));
      const page = "page" in p
        ? `per: ${p.per ? this.value(p.per, "number") : "25"}, page: ${this.value(p.page!, "number")}, onPage: ${this.handler(b.on.page!, "number")}`
        : `per: Math.max(1, rows.length), page: 1, onPage: () => {}`;
      const sort = "sort" in p ? `sort: ${this.value(p.sort!, "name")}, onSort: ${this.handler(b.on.sort!, "text")}` : `sort: "", onSort: () => {}`;
      // a column worked out from the row sorts by what it works out: its value, or its words
      const made = cols.filter((c): c is TableCol => !("from" in c) && c.sort && !!(c.value || c.text));
      const value = made.length ? `value: (item, key) => (${made.map((c) => `key === ${q(c.key)} ? ${c.value ? this.expr(c.value) : this.text(c.text!)} : `).join("")}R.get(item, (${fields} as Record<string, string[]>)[key] ?? []))` : `value: (row, key) => R.get(row, (${fields} as Record<string, string[]>)[key] ?? [])`;
      attrs.push(`server={((rows: unknown[]) => ${heldPage}(rows, { ${page}, ${sort}, ${value} }))(${rows})}`);
    } else attrs.push(`key={rows.length}`, `rows={rows}`, `page={0}`);
    attrs.push(p.key!.kind === "list" ? `rowKey={(item, i) => R.keyOfAll(item, ${q(p.key.items.map((k) => (k as { value: string }).value))}, i)}` : `rowKey={(item, i) => R.keyOf(item, ${q([(p.key as { value: string }).value])}, i)}`);
    if (p.id) attrs.push(`rowId={(item) => R.rowId(R.get(item, ${q([(p.id as { value: string }).value])}))}`);
    for (const k of ["unit", "empty", "caption"] as const) if (p[k]) attrs.push(`${k}={${this.value(p[k]!, REGISTRY.get("Table")!.props[k]!.type)}}`);
    if (p.captionHidden) attrs.push(`captionHidden={${this.value(p.captionHidden, "flag")}}`);
    const sorts = (c: TableCol) => (sortable ? `, sort: A.canSort(sortable, ${q(c.key)})` : c.sort ? ", sort: true" : "");
    // a column as written; one that is there while something of the page is so (`when`); and columns from data, read when
    // the page is drawn (`from`), which sort by the server's own list where there is one
    const one = (c: TableCol) => `{ key: ${q(c.key)}, head: ${this.text(c.head)}${c.num ? ", num: true" : ""}${c.wrap ? ", wrap: true" : ""}${sorts(c)}${c.lead ? ", lead: true" : ""}, cell: (item${c.when ? ": unknown" : ""}) => ${this.cell(c)} }`;
    const colSrc = cols.map((c) => ("from" in c ? `${inner}  ...R.colsOf(${this.expr(c.from)}${sortable ? ", sortable" : ""}),` : c.when ? `${inner}  ...(${this.bool(c.when)} ? [${one(c)}] : []),` : `${inner}  ${one(c)},`)).join("\n");
    // with columns from data among them, one a key: a data column on a field a written one shows gives way
    const fromData = cols.some((c) => "from" in c);
    const table = `<${C}<unknown>\n${attrs.map((a) => `${inner}${a}`).join("\n")}\n${inner}cols={${fromData ? "R.oneEach(" : ""}[\n${colSrc}\n${inner}]${fromData ? ")" : ""}}\n${pad}/>`;
    if (paged) return sortable ? `${pad}{((sortable: string[]) => (\n${pad}${table}\n${pad}))(${sortable})}` : `${pad}${table}`;
    // A table with no page state shows every row. components/Table keeps how many it showed first (its Show more),
    // so one that opened on 2 rows of a filter showed 2 of 10 once the filter was cleared, with no button (QA-4). Its
    // key is its row count: when the count changes it starts again, on all of them.
    return held ? `${pad}${table}` : `${pad}{((rows: unknown[]) => (\n${pad}${table}\n${pad}))(${rows})}`;
  }
}

/** One page as its component's source, and its words (key -> English). `header` is the lines that say it is generated. */
/** What a source asks at the page's default state, as the page table declares it (the data-strict step holds a
 *  page to it). `reads` is the one address a source asks, where the page file alone says it. A source whose read
 * rests on the page's data cannot be said whole when the page is compiled: it has a condition of its own,
 *  it sends an order only where its data says the key sorts, or its address carries a value of another source's
 *  data. It is declared in `may`, as each form it may take: a read the page is allowed and not held to make. A value
 *  from data is written `*`, which stands for one part of the path or one value of the query. Nothing where a value
 * is a parameter of the path and no address is given for it. Such a source was declared with its
 *  default order whatever its data said, and the check failed for a kind that did not sort by it. */
export function readForms(page: PageFile, d: ApiSource, params?: Readonly<Record<string, string>>): { reads: string[]; may: string[] } {
  // a feed asks for nothing by a read but its first list: the line it listens on is no read
  if (d.feed) return { reads: d.feed.start ? [d.feed.start] : [], may: [] };
  // in the reader's language: kit check reads in English, so the English is what the page asks; the others it may
  const own = formsIn(page, d, "en", params);
  return d.lang ? { reads: own.reads, may: [...own.may, ...d.lang.flatMap((l) => { const f = formsIn(page, d, l, params); return [...f.reads, ...f.may]; })] } : own;
}
function formsIn(page: PageFile, d: ApiSource, lang: string, params?: Readonly<Record<string, string>>): { reads: string[]; may: string[] } {
  // members only: a reader who is signed out asks for none of it, and kit check opens pages signed out
  let loose = d.when !== undefined || !!d.members || !!page.page.members;
  const at = (e: Expr): string | null => {
    if (e.op === "lit") return String(e.value);
    if (e.op === "path" && e.root === "lang") return lang;
    if (e.op === "path" && e.root === "state") return String(page.state[e.path[0]!]!.default);
    if (e.op === "path" && e.root === "param") return params ? params[e.path[0]!] ?? null : null;
    if (e.op === "path" && e.root === "data") { loose = true; return "*"; }
    return null;
  };
  const none = { reads: [], may: [] };
  const parts: (string | [unknown])[] = [];
  for (const p of d.path.parts) { if (typeof p === "string") { parts.push(p); continue; } const v = at(p.expr); if (v === null) return none; parts.push([v]); }
  const query: Record<string, unknown> = {};
  for (const [k, e] of Object.entries(d.query)) { const v = at(e); if (v === null) return none; query[k] = v; }
  const paged = (sortable?: unknown) => pagedQuery(d.paged!.as, d.paged!.per, page.state[d.paged!.page]!.default, d.paged!.sort ? page.state[d.paged!.sort]!.default : "", d.paged!.order, sortable);
  // the order is sent only where the data says the key sorts: with it, and without
  const forms = !d.paged ? [query] : d.paged.sortable ? [{ ...query, ...paged() }, { ...query, ...paged([]) }] : [{ ...query, ...paged() }];
  if (d.paged?.sortable) loose = true;
  const out = [...new Set(forms.map((f) => apiAddress(parts, f)).filter((x): x is string => x !== null))];
  return loose ? { reads: [], may: out } : { reads: out, may: [] };
}

/** the values of a page's parameters at one of its addresses ("/dex/eq" for "/dex/:kind") */
const paramsAt = (pattern: string, address: string): Record<string, string> => { const got = address.split("/"); return Object.fromEntries(pattern.split("/").flatMap((w, i) => { if (!w.startsWith(":")) return []; let v = got[i] ?? ""; try { v = decodeURIComponent(v); } catch { /* as it is written */ } return [[w.slice(1), v]]; })); };

/** whether words have a pair of backticks round something: the code face */
const hasCode = (t: Text): boolean => /`[^`]+`/.test(t.parts.map((p) => (typeof p === "string" ? p : "\u0000")).join(""));

export function emitPage(page: PageFile, header: string): { source: string; words: Map<string, string>; reads: string[]; may: string[]; samples: { path: string; reads: string[]; may: string[] }[];
  /** the feeds the page listens on: paths on the app's own host, the same at every address of the page;
   *  one that sends a keep-alive says its word, the one thing the page may send down it */
  feeds: (string | { path: string; says: string })[] } {
  const out = new Out(page), h = page.page;
  // Each block of the layout's first level that reads an api source waits for it: the kit's line stands above the
  // first block that reads a source (reading, slow, failed with Try again, too many requests), and the block is drawn
  // once there is something to draw: the answer, or the source's snapshot until it comes. So no page writes a read's
  // states, and every page says them the same way.
  const lined = new Set<string>();
  const isApi = (n: string) => page.data[n]?.kind === "api";
  // what a source rests on: one made from another's data rests on that one; a paged source whose sortable keys come
  // from data rests on where they come from. A block waits for every read its data rests on.
  const named = (e: Expr): string[] => (e.op === "path" ? (e.root === "data" ? [e.path[0]!] : []) : e.op === "lit" ? [] : e.op === "list" || e.op === "first" ? e.items.flatMap(named) : "b" in e ? [...named(e.a), ...named(e.b)] : named(e.a));
  // whether a value comes from the page's own address, or from its state; and from a state that names a thing, not one
  // a filter on the page sets
  const whose = (e: Expr) => holdsPath(e, (p) => p.root === "param"), chosen = (e: Expr) => holdsPath(e, (p) => p.root === "state");
  const picked = (e: Expr) => holdsPath(e, (p) => p.root === "state" && (!out.narrows.has(p.path[0]!) || out.picks.has(p.path[0]!)));
  const inAddress = (d: ApiSource): string[] => [...d.path.parts.flatMap((x) => (typeof x === "string" ? [] : named(x.expr))), ...Object.values(d.query).flatMap(named)];
  const inText = (t: Text | undefined): Expr[] => (t ? t.parts.flatMap((x) => (typeof x === "string" ? [] : [x.expr])) : []);
  const firstReads = (d: FirstSource | FieldsSource | SeriesSource): Expr[] => (d.kind === "series" ? [d.of]
    : d.kind === "fields" ? [...d.of, ...d.keys.flatMap((k) => [...inText(k.label), ...inText(k.text), ...(k.when ? [k.when] : [])]), ...(d.hide && !Array.isArray(d.hide) ? [d.hide] : [])]
    : [...d.entries.flatMap((e) => ("keys" in e ? e.of : inText(e.text))), ...d.not]);
  const needs = (n: string): string[] => { const d = page.data[n]; return d?.kind === "from" ? [...named(d.of), ...(d.columns ? named(d.columns) : [])] : d?.kind === "first" || d?.kind === "fields" || d?.kind === "series" ? firstReads(d).flatMap(named) : d?.kind === "api" ? [...(d.paged?.sortable ? named(d.paged.sortable) : []), ...(d.when ? named(d.when) : []), ...inAddress(d)] : []; };
  const rests = (n: string, seen = new Set<string>()): string[] => { if (seen.has(n)) return []; seen.add(n); return [n, ...needs(n).flatMap((x) => rests(x, seen))]; };
  // filled once the whole layout is written: the line of a source some block reads as a list with no words of its own
  // for none says so itself, so a page is never left blank
  const EMPTY = (n: string) => `\uE000empty:${n}\uE000`;
  // members only: a source that is, or every source of a page that is. Its line draws the sign-in notice for a 401
  // (with the source's own words where it gives them; a page's notice stands in place of its whole layout) and says a
  // 403 with no Try again. Nothing of this is written for a page or a source that does not say it.
  const members = (d: ApiSource): boolean => !d.feed && (!!d.members || !!h.members);
  const membersWords = (m: { what?: string; why?: string }): string => [m.what ? `what: ${out.said(m.what)}` : "", m.why ? `why: ${out.said(m.why)}` : ""].filter(Boolean).join(", ");
  const lineMembers = (d: ApiSource): string => (!members(d) ? "" : d.members && membersWords(d.members) ? ` members={{ ${membersWords(d.members)} }}` : " members");   // a place kept in the text for it: a character no page file's words reach the source with unquoted
  const body = page.layout.map((b) => {
    const all = out.used.data; out.used.data = new Set();
    out.blockInside = new Map();
    const plain = out.block(b, "        ");
    // a widget or an each all of whose own lists hold no row is not drawn, where it has no words of its own for that:
    // the kit's line says there is nothing to show
    const alone = b.kind === "widget" || b.kind === "each";
    const hollow = alone ? [...out.blockInside].filter(([n]) => isApi(n) && !(page.data[n] as ApiSource).paged && !(page.data[n] as ApiSource).feed).map(([n, ptrs]) => `!A.noRows(api_${n}, ${q([...ptrs].sort())})`).sort() : [];
    const mine = [...new Set([...out.used.data].flatMap((n) => rests(n)))].filter(isApi).sort();
    for (const n of out.used.data) all.add(n);
    out.used.data = all;
    if (!mine.length) return plain;
    out.used.fragment = true;
    const feeds = mine.filter((n) => !!(page.data[n] as ApiSource).feed);
    const Line = mine.some((n) => !feeds.includes(n)) ? out.take(`${KIT}/components/ApiLine`, "ApiLine") : "", FLine = feeds.length ? out.take(`${KIT}/components/FeedLine`, "FeedLine") : "";
    const lines2 = mine.filter((n) => !lined.has(n)).flatMap((n) => { lined.add(n); const label = (page.data[n] as ApiSource).label; const heldLine = (page.data[n] as ApiSource).hold ? [`        {api_${n}.has ? <${out.take(`${KIT}/components/HeldLine`, "HeldLine")} read={api_${n}}${label ? ` what={${out.said(label)}}` : ""} /> : null}`] : []; return [feeds.includes(n) ? `        <${FLine} read={api_${n}}${label ? ` what={${out.said(label)}}` : ""} />` : `        <${Line} read={api_${n}}${label ? ` what={${out.said(label)}}` : ""}${EMPTY(n)}${lineMembers(page.data[n] as ApiSource)} />`, ...heldLine]; });
    // a block that shows a feed is held still while a reader's pointer or focus is in it: its new items wait
    const still = mine.filter((n) => !!(page.data[n] as ApiSource).feed || !!(page.data[n] as ApiSource).hold);
    const Hold = still.length ? out.take(`${KIT}/components/FeedHold`, "FeedHold") : "";
    const [open, close] = still.length ? [`          <${Hold} read={${still.length > 1 ? `[${still.map((n) => `api_${n}`).join(", ")}]` : `api_${still[0]}`}}>`, `          </${Hold}>`] : [`          <Fragment>`, `          </Fragment>`];
    return [...lines2, `        {${[...mine.map((n) => `api_${n}.has`), ...hollow].join(" && ")} ? (`, open, out.block(b, "            "), close, `        ) : null}`].join("\n");
  }).join("\n").replace(/\uE000empty:(\w+)\uE000/g, (_m, n: string) => {
    // the line speaks for lists inside a map only where the page reads nothing else of the source: with a fact or two
    // drawn beside them, "nothing to show" would be wrong, and the widget whose lists are empty is simply not drawn
    const inside = out.reads.inside.get(n) ?? new Map<string, boolean>(), bareInside = [...inside].filter(([, bare]) => bare).map(([ptr]) => ptr).sort();
    const onlyLists = [...(out.reads.fields.get(n) ?? [])].every((ptr) => [...inside.keys()].some((l) => ptr === l || ptr.startsWith(`${l}/`)));
    if ((page.data[n] as ApiSource).feed) return "";
    return `${out.reads.bare.has(n) && !(page.data[n] as ApiSource).paged ? " empty" : ""}${bareInside.length && onlyLists && bareInside.length === inside.size && !(page.data[n] as ApiSource).paged ? ` lists={${q(bareInside)}}` : ""}`;
  });
  // What the page says of itself once its data is here: its name and description from the data, the line a reader sees,
  // and whether it is there at all. Each is read once every read it rests on has answered; until then the page table's
  // words stand. The data these read is the page's, so it is read like any block's.
  const own = out.used.data; out.used.data = new Set();
  // words with a value missing are not said: a kind with no name left an empty h1 and "Every slot"; the page's own
  // title and description stand then. A value alone that is empty is no name already (lib/seo describe).
  const whole = (t: Text): string | null => { const vals = t.parts.flatMap((x) => (typeof x === "string" ? [] : [out.expr(x.expr)])); return vals.length ? `R.allSaid([${vals.join(", ")}])` : null; };
  const alone = (t: Text) => t.parts.length === 1 && typeof t.parts[0] !== "string";
  const orNone = (t: Text, code: string) => (alone(t) || !whole(t) ? code : `${whole(t)} ? ${code} : ""`);
  const saidTitle = h.said?.title ? out.text(h.said.title) : null, saidDesc = h.said?.description ? out.text(h.said.description) : null, saidTab = h.said?.tab ? out.text(h.said.tab) : null;
  const lede = h.lede ? (hasCode(h.lede) ? `R.coded(${out.text(h.lede, false, true)})` : out.text(h.lede)) : null, found = h.found ? out.bool(h.found) : null, saidIndex = h.said?.index ? out.bool(h.said.index) : null;
  const headData = [...new Set([...out.used.data].flatMap((n) => rests(n)))].filter(isApi).sort();
  for (const n of out.used.data) own.add(n);
  out.used.data = own;
  const ownHead = !!(saidTitle || saidDesc || lede || found || saidIndex || saidTab);
  const titleReady = saidTitle && whole(h.said!.title!) ? `ready && ${whole(h.said!.title!)}` : "ready", ledeReady = lede && whole(h.lede!) ? `ready && ${whole(h.lede!)}` : "ready";
  const head = [
    h.kicker ? `      <p className="kicker">{R.words(${q(out.keyed(`app.pages.${h.path}.kicker`, literal(h.kicker)))}, ${q(literal(h.kicker))})}</p>` : "",
    `      <h1>{${saidTitle ? `${titleReady} ? ${saidTitle} : ${out.head("title", h.title)}` : out.head("title", h.title)}}</h1>`,
    `      <p className="lede">{${lede ? `${ledeReady} ? ${lede} : ${out.head("description", h.description)}` : out.head("description", h.description)}}</p>`,
  ].filter(Boolean).join("\n");
  const names = Object.keys(page.state);
  const data = [...new Set([...out.used.data].flatMap((n) => rests(n)))].sort(), apis = data.filter(isApi), froms = data.filter((n) => ["from", "first", "fields", "series"].includes(page.data[n]!.kind));
  // a source made from another, or one whose address waits on another's answer: the data is then filled in the order
  // the sources rest on each other. A page with neither is written as it always was.
  const staged = froms.length > 0 || apis.some((n) => !!(page.data[n] as ApiSource).paged?.sortable || named((page.data[n] as ApiSource).when ?? { op: "lit", value: null }).length > 0 || inAddress(page.data[n] as ApiSource).length > 0);
  // a list that a source is picked from is read as a list (and none matching is the page's to say, not the kit's
  // line's): said before the reads are written, which say what each answer is read as
  for (const n of froms) { const d = page.data[n] as Extract<PageFile["data"][string], { kind: "from" }>; if (d.where) out.listOf(d.of, true); }
  // the api sources' reads, written before the imports are: their addresses may read the state and the parameters
  const plainStat = (name: string, d: { pointer?: string }) => (d.pointer ? `R.pointer(${name}, ${q(d.pointer)})` : `${name} as unknown`);
  const inLangName = (name: string, l: string) => `${name}_${l.replace(/-/g, "_")}`;
  // in more than one language: the reader's, else English
  const stat = (name: string, d: StaticSource) => (d.lang ? `R.byLang({ en: ${plainStat(name, d)}, ${Object.entries(d.lang).map(([l, x]) => `${q(l)}: ${plainStat(inLangName(name, l), x)}`).join(", ")} })` : plainStat(name, d));
  const readOf = (n: string) => {
    const d = page.data[n] as ApiSource;
    const asks = d.lang ? "useApiIn" : "useApi", asked1 = (code: string) => (d.lang ? `(lang) => ${code}, ${q(d.lang)}` : code);
    // a feed: every word of it is the page file's own
    if (d.feed) return `  const api_${n} = A.useFeed(${q(d.path.parts[0])}, { ${[`keep: ${d.feed.keep}`, d.feed.needs.length ? `needs: ${q(d.feed.needs)}` : "", d.feed.key ? `key: ${q(d.feed.key)}` : "", d.feed.start ? `start: ${q(d.feed.start)}` : "", d.feed.rows ? `rows: ${q(d.feed.rows)}` : "", d.feed.only ? `only: ${q(d.feed.only)}` : "", d.feed.ping ? `ping: ${q(d.feed.ping)}` : "", d.feed.keys ? `keys: ${q(d.feed.keys)}` : "", d.feed.time ? `time: ${q(d.feed.time)}` : ""].filter(Boolean).join(", ")} });`;
    if (d.lang) out.langVar = "lang";
    const parts = d.path.parts.map((x) => (typeof x === "string" ? q(x) : `[${out.expr(x.expr)}]`));
    // how the order is sent, and which: said only where the page file says other than the kit's own way
    const g = d.paged, more = g && (g.order === "desc" || g.sortable) ? `, ${q(g.order ?? "signed")}${g.sortable ? `, ${out.expr(g.sortable)}` : ""}` : "";
    const query = [...Object.entries(d.query).map(([k, e]) => `${/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) ? k : q(k)}: ${out.expr(e)}`), ...(g ? [`...A.pagedQuery(${q(g.as)}, ${g.per}, state.${g.page}, ${g.sort ? `state.${g.sort}` : `""`}${more})`] : [])];
    out.langVar = "R.language()";
    if (d.paged) out.used.state = true;
    // what the page reads the answer as: a paged source's rows are a list at their pointer; a source read whole as a
    // list is one; a source read only by its fields is a map. One read both ways is held to neither.
    const asList = d.paged ? d.paged.rows : out.reads.lists.has(n) && !out.reads.maps.has(n) ? "" : null, asMap = !d.paged && out.reads.maps.has(n) && !out.reads.lists.has(n);
    // and the lists it reads inside a source read as a map: one that is there and is no list is a failure
    const inside = d.paged ? [] : [...(out.reads.inside.get(n) ?? []).keys()].sort();
    // which of the query's keys say whose answer it is: a value of the page's own address; and one from its state, where
    // the source is read as one record (its fields, with no list in it) or the key is "id" (the record picked before
    // stayed when the next one's read failed). Any other state is a filter, and the rows stay while it changes: so is one
    // that a filter on the page sets (totals went blank at each letter typed). An "id" from another source's answer names
    // a record too (a detail stayed when a timer's read named the next one, and that one's read failed).
    const one = asMap && !inside.length, naming = Object.keys(d.query).filter((k) => holdsPath(d.query[k]!, (p) => p.root === "lang") || whose(d.query[k]!) || (one && picked(d.query[k]!)) || (k === "id" && (chosen(d.query[k]!) || named(d.query[k]!).length > 0)));
    const opts = [...(d.snapshot ? [`snapshot: ${stat(`snap_${n}`, d.snapshot)}`] : []), ...(d.pointer ? [`at: ${q(d.pointer)}`] : []), ...(asList !== null ? [`list: ${q(asList)}`] : []), ...(asMap ? [`map: true`] : []), ...(inside.length ? [`lists: ${q(inside)}`] : []), ...(d.must ? [`must: ${q(d.must)}`] : []), ...(d.every ? [`every: ${d.every}`] : []), ...(d.within ? [`within: ${d.within}`] : []), ...(d.nudge ? [`nudge: ${q(d.nudge)}`] : []),
      ...(naming.length ? [`names: ${q(naming)}`] : []), ...(members(d) ? [`members: true`] : []), ...(out.used.read.has(n) ? [`stamp: true`] : [])];
    // an address that waits on another source's answer (the keys the server sorts by) asks nothing until it is here
    const waits = [...new Set(needs(n).flatMap((x) => rests(x)))].filter(isApi).sort();
    const address = `A.apiAddress([${parts.join(", ")}]${query.length ? `, { ${query.join(", ")} }` : ""})`;
    // its own condition: not so, the source is not asked at all (false); read once what it rests on is here
    const asked = d.when ? `${out.bool(d.when)} ? ${address} : false` : address;
    const read = `A.${asks}(${asked1(waits.length ? `${waits.map((w) => `api_${w}.has`).join(" && ")} ? ${d.when ? `(${asked})` : asked} : undefined` : asked)}${opts.length ? `, { ${opts.join(", ")} }` : ""})`;
    // held still under a reader
    if (d.hold) return `  const api_${n} = A.useHeldApi(${read}, { rows: ${q(d.hold.rows)}, key: ${q(d.hold.key)} });`;
    return `  const api_${n} = ${read};`;
  };
  const fromOf = (n: string) => {
    const made = page.data[n]!;
    // the first of several that says something: each entry gives what it would say, words only when every value in them
    // is there a record's fields as rows: each entry of keys with its fields, its words, and how a field is said
    const words = (labels: Record<string, string> | undefined) => (labels ? `, labels: { ${Object.entries(labels).map(([k, w]) => `${q(k)}: ${out.said(w)}`).join(", ")} }` : "");
    const fn = (code: string) => `(${/\bitem\b/.test(code) ? "item" : ""}) => ${code}`;
    if (made.kind === "fields") {
      const keys = made.keys.map((k) => `{ ${[`key: ${q(k.key)}`, k.label ? `label: ${out.text(k.label)}` : "", k.text ? `text: ${fn(out.text(k.text))}` : "", k.when ? `when: ${fn(out.bool(k.when))}` : "", k.zero === false ? "zero: false" : ""].filter(Boolean).join(", ")} }`);
      const hide = made.hide === undefined ? "" : `, hide: ${Array.isArray(made.hide) ? q(made.hide) : out.expr(made.hide)}`;
      return `  DATA.${n} = R.fields([${made.of.map((x) => out.expr(x)).join(", ")}], { keys: [${keys.join(", ")}]${made.rest ? ", rest: true" : ""}${made.nested ? ", nested: true" : ""}${hide}${words(made.labels)}${made.limit !== undefined ? `, limit: ${made.limit}` : ""} });`;
    }
    // one series per numeric field of a list
    if (made.kind === "series" && made.by) { const b = made.by; return `  DATA.${n} = R.seriesBy(${out.expr(made.of)}, { by: ${q(b.field)}, x: ${q(made.x)}, y: ${q(b.y)}${b.label ? `, label: ${q(b.label)}` : ""}${b.id ? `, id: ${q(b.id)}` : ""}, as: ${q(b.as)}${made.only ? `, only: ${q(made.only)}` : ""}${words(made.labels)}${made.limit !== undefined ? `, limit: ${made.limit}` : ""} });`; }
    if (made.kind === "series") return `  DATA.${n} = R.seriesOf(${out.expr(made.of)}, { x: ${q(made.x)}${made.not.length ? `, not: ${q(made.not)}` : ""}${made.only ? `, only: ${q(made.only)}` : ""}${words(made.labels)}${made.limit !== undefined ? `, limit: ${made.limit}` : ""} });`;
    if (made.kind === "first") {
      const entries = made.entries.map((e) => {
        if ("keys" in e) return `() => R.keyed([${e.of.map((x) => out.expr(x)).join(", ")}], ${q(e.keys)})`;
        const vals = e.text.parts.flatMap((x) => (typeof x === "string" ? [] : [out.expr(x.expr)]));
        return vals.length ? `() => (R.allSaid([${vals.join(", ")}]) ? [${out.text(e.text)}] : [])` : `() => [${out.text(e.text)}]`;
      });
      return `  DATA.${n} = R.firstSaid([${entries.join(", ")}]${made.not.length ? `, [${made.not.map((x) => out.expr(x)).join(", ")}]` : ""});`;
    }
    const d = made as Extract<PageFile["data"][string], { kind: "from" }>;
    // rows that are lists, as records by the names of their places
    if (d.columns) return `  DATA.${n} = R.namedRows(${out.expr(d.of)}, ${out.expr(d.columns)});`;
    // every item that matches, as a list, or the first alone
    if (d.all) return `  DATA.${n} = R.each(${out.expr(d.of)}, { where: (item) => ${out.bool(d.where!)} });`;
    return `  DATA.${n} = R.pick(${out.expr(d.of)}, ${d.where ? `{ where: (item) => ${out.bool(d.where)} }` : `{ key: ${out.expr(d.key!)} }`});`;
  };
  // in the order the sources rest on each other: a read, then what is made from it, then a read that waits on that
  const order: string[] = [];
  { const left = new Set([...apis, ...froms]); while (left.size) { const next = [...left].sort().filter((n) => needs(n).every((x) => !left.has(x))); if (!next.length) break; for (const n of next) { order.push(n); left.delete(n); } } }
  // the sources that come in more than one language: one line at the top says it where any of them had only English for
  // this reader
  const spoken = data.filter((n) => { const d = page.data[n]!; return (d.kind === "static" || d.kind === "api") && !!d.lang; }), inLang = spoken.filter((n) => page.data[n]!.kind === "static");
  const fellLine = spoken.length ? `        <${out.take(`${KIT}/components/LangLine`, "LangLine")} fell={${spoken.map((n) => (page.data[n]!.kind === "api" ? `!!api_${n}.fell` : `langOf(${q(Object.keys((page.data[n] as StaticSource).lang!))}).fell`)).join(" || ")}} />\n` : "";
  const steps = staged ? order.flatMap((n) => (isApi(n) ? [readOf(n), `  DATA.${n} = api_${n}.data;`] : [fromOf(n)])) : [];
  const reads = staged ? [] : apis.map(readOf);
  // a source whose address carries a parameter of the page's path and answers 404: there is no such thing
  const byParam = apis.filter((n) => (page.data[n] as ApiSource).path.parts.some((x) => typeof x !== "string" && x.expr.op === "path" && x.expr.root === "param"));
  const pageSays: string[] = [];
  if (ownHead || byParam.length) {
    // A source with a condition of its own that is off has answered all it will: the head does not wait on it. The
    // reference's slot page, whose slot is asked only for a kind there is, drew an empty body for a kind there is not:
    // its "found" was never read, because the slot it waited on was never asked.
    const settled = (n: string) => ((page.data[n] as ApiSource).when ? `(api_${n}.fresh || api_${n}.state === "off")` : `api_${n}.fresh`);
    if (ownHead) pageSays.push(`  const ready = ${headData.length ? headData.map(settled).join(" && ") : "true"};`);
    const gone = [...byParam.map((n) => `A.notFound(api_${n})`), ...(found ? [`(ready && !${found})`] : [])];
    if (gone.length) pageSays.push(`  const gone = ${gone.join(" || ")};`);
    const says = saidTitle || saidDesc || saidIndex || saidTab ? `ready ? { ${[saidTitle ? `name: ${orNone(h.said!.title!, saidTitle)}` : "", saidDesc ? `description: ${orNone(h.said!.description!, saidDesc)}` : "", saidIndex ? `index: ${saidIndex}` : "", saidTab ? `tab: ${whole(h.said!.tab!) ? `${whole(h.said!.tab!)} ? ${saidTab} : ""` : saidTab}` : ""].filter(Boolean).join(", ")} } : null` : "null";
    pageSays.push(`  R.usePageHead(${gone.length ? `gone ? "gone" : ${says}` : says});`);
    if (gone.length) pageSays.push(`  if (gone) return <${out.take(`${KIT}/components/NotHere`, "NotHere")} path={R.herePath()} />;`);
  }
  const hasState = names.length > 0 && (out.used.state || out.used.set);
  // a members-only page: signed out, or a read answered 401, the kit's sign-in notice stands in place of the whole
  // layout, under the page's own title and lede
  const gate = h.members ? `  const signedOut = A.useMembersOut([${apis.filter(members).map((n) => `api_${n}`).join(", ")}]);` : "";
  const MO = h.members ? out.take(`${KIT}/components/MembersOnly`, "MembersOnly") : "";
  if (h.members) out.used.fragment = true;
  const moAttrs = h.members ? [h.members.what ? ` what={${out.said(h.members.what)}}` : "", h.members.why ? ` why={${out.said(h.members.why)}}` : ""].join("") : "";
  const stack = h.members ? [`        {signedOut ? <${MO}${moAttrs} /> : (`, `          <Fragment>`, body, `          </Fragment>`, `        )}`].join("\n") : body;
  const lines: string[] = [header];
  if (out.used.fragment) lines.push(`import { Fragment } from "react";`);
  for (const [from, set] of [...out.imports].sort(([a], [b]) => a.localeCompare(b))) lines.push(`import { ${[...set].sort().join(", ")} } from ${q(from)};`);
  lines.push(`import { ${inLang.length ? "langOf, " : ""}useCopy } from ${q(`${KIT}/lib/copy`)};`);
  if (apis.length || h.members) lines.push(`import * as A from ${q(`${KIT}/lib/pageapi`)};`);
  lines.push(`import * as R from ${q(`${KIT}/lib/pagerun`)};`);
  if (hasState) lines.push(`import type { StateDef } from ${q(`${KIT}/types/page`)};`);
  const byModule = new Map<string, string[]>();
  const from = (mod: string, spec: string) => { (byModule.get(mod) ?? byModule.set(mod, []).get(mod)!).push(spec); };
  for (const n of data) { const d = page.data[n]!; if (d.kind === "static") { from(d.module, `${d.export} as data_${n}`); for (const [l, x] of Object.entries(d.lang ?? {})) from(x.module, `${x.export} as ${inLangName(`data_${n}`, l)}`); } else if (d.kind === "api" && d.snapshot) from(d.snapshot.module, `${d.snapshot.export} as snap_${n}`); }
  for (const [mod, specs] of [...byModule].sort(([a], [b]) => a.localeCompare(b))) lines.push(`import { ${specs.join(", ")} } from ${q(`../../data/${mod}`)};`);
  lines.push("");
  const fields = data.map((n) => `${n}: ${page.data[n]!.kind === "static" ? stat(`data_${n}`, page.data[n] as StaticSource) : `api_${n}.data`}`).join(", ");
  // a page of static data alone keeps its data outside the component, as it always has; with an api source the
  // data is the read's, made in the component
  if (data.length && !apis.length && !staged && !inLang.length) lines.push(`const DATA = { ${fields} };`, "");
  if (hasState) {
    lines.push(`type State = { ${names.map((n) => `${n}: ${stateType(page.state[n]!)}`).join("; ")} };`);
    lines.push(`const STATE: { readonly [K in keyof State]: StateDef } = {`, ...names.map((n) => `  ${n}: ${q(page.state[n])},`), `};`, "");
  }
  lines.push(`export default function ${pascal(page.name)}Page(${out.used.params ? "{ params }: R.PageProps" : ""}) {`, `  useCopy();`);
  if (out.used.clock) lines.push(`  R.useClock();`);
  if (hasState) lines.push(`  const [state${out.used.set ? ", set" : ""}] = R.usePageState<State>(STATE);`);
  if (staged) lines.push(`  const DATA: Record<string, unknown> = { ${data.filter((n) => page.data[n]!.kind === "static").map((n) => `${n}: ${stat(`data_${n}`, page.data[n] as StaticSource)}`).join(", ")} };`, ...steps);
  else if (apis.length || inLang.length) lines.push(...reads, `  const DATA = { ${fields} };`);
  // a pull reads the page's api sources again (`refresh: true`), as a hand page's useRefresh(read.reload)
  if (h.refresh) lines.push(`  A.usePull([${apis.filter((n) => !(page.data[n] as ApiSource).feed).map((n) => `api_${n}`).join(", ")}]);`);
  if (gate) lines.push(gate);
  lines.push(...pageSays, `  return (`, `    <article data-page=${q(page.name)}>`, head, `      <div className="pg-stack">`, `${fellLine}${stack}`, `      </div>`, `    </article>`, `  );`, `}`, "");
  // what a widget reads at itself, a part under its address: "*" for a value the page file does not know
  const shelves = (params?: Readonly<Record<string, string>>) => [...new Set(out.shelves.flatMap((parts) => {
    const at = parts.map((x): string | [unknown] => (typeof x === "string" ? x : [x.expr.op === "path" && x.expr.root === "param" ? params?.[x.expr.path[0]!] : "*"]));
    const a = apiAddress([...at, "/*"]);
    return a ? [a] : [];
  }))];
  // each sample address of a page with a parameter, with what the page asks for there at its default state
  const declared = (params?: Readonly<Record<string, string>>) => { const f = apis.map((n) => readForms(page, page.data[n] as ApiSource, params)); return { reads: f.flatMap((x) => x.reads), may: [...f.flatMap((x) => x.may), ...shelves(params)] }; };
  const samples = (h.samples ?? []).map((path) => ({ path, ...declared(paramsAt(h.path, path)) }));
  const feedOf = new Map<string, string | { path: string; says: string }>();
  for (const n of apis) { const d = page.data[n] as ApiSource; if (!d.feed) continue; const path = d.path.parts[0] as string, had = feedOf.get(path); if (d.feed.ping) feedOf.set(path, { path, says: d.feed.ping.say }); else if (had === undefined) feedOf.set(path, path); }
  const feeds = [...feedOf.keys()].sort().map((k) => feedOf.get(k)!);
  return { source: lines.join("\n"), words: out.words, ...declared(), samples, feeds };
}
