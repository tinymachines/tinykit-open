// The closed expressions and text of a page file (the app language v0, docs/app-language.md), read into the typed
// form (src/types/page.ts). An expression is a path ($data.name, $state.name, $item.field, $param.name), a literal, a
// comparison (== != < <= > >=), arithmetic, not, in, contains, count() or sum(), and nothing else: there is no call
// but those two, no index but a path's, no assignment. Text may carry {expression|formatter:argument}; anything else
// in it is words. What does not read as one of these is a fault that says what is allowed.
import type { Expr, Format, FormatName, Root, Text, TextPart } from "../../src/types/page";

export const FORMATS: readonly FormatName[] = ["date", "time", "number", "round", "bytes", "plural", "cut", "upper", "link", "map", "auto", "band", "json", "outside", "ago", "local"];
export const OPERATORS = "a path ($data.name, $state.name, $item.field, $param.name), a number, 'words', true, false, null, a [list], == != < <= > >=, + - * /, and, or, not, in, contains, count() and sum(), and first(a, b), the first of several that says something; max() and min() of a list, and days(a, b) from one moment to another; and $lang, the language the page is read in";
/** names no path may step through: a value's own fields only, never what it inherits */
export const FORBIDDEN = ["__proto__", "prototype", "constructor"];
export const ROOTS: readonly Root[] = ["data", "state", "item", "param", "event", "read", "lang"];
/** v0's bounds on what one value may be made of: an expression's length and depth, and how many formatters follow a
 *  value. Past them a page is refused with a line, not compiled into something no tool can read (QA-4: a chain of 5,000
 *  formatters wrote TypeScript that TypeScript could not parse). */
export const MAX_EXPR = 2000, MAX_DEPTH = 24, MAX_FORMATS = 8;
const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

type Tok = { t: "num"; v: number } | { t: "str"; v: string } | { t: "word"; v: string } | { t: "path"; root: Root; path: string[] } | { t: "op"; v: string };

function lex(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  const fail = (why: string): never => { throw new Error(`${why} in "${src}". An expression is ${OPERATORS}`); };
  while (i < src.length) {
    const c = src[i]!;
    if (/\s/.test(c)) { i++; continue; }
    if (c === "$") {
      const m = /^\$([A-Za-z_][A-Za-z0-9_]*)((?:\.[A-Za-z0-9_]+)*)/.exec(src.slice(i));
      if (!m) fail(`"$" is not the start of a path`);
      const root = m![1] as Root;
      if (!ROOTS.includes(root)) fail(`"$${m![1]}" is not something a page can read ($data, $state, $item, $param, $read, $lang)`);
      const path = m![2] ? m![2]!.slice(1).split(".") : [];
      for (const p of path) if (FORBIDDEN.includes(p) || !(NAME.test(p) || /^\d+$/.test(p))) fail(`"${p}" is not a field a path may step through`);
      out.push({ t: "path", root, path }); i += m![0].length;
      if (src[i] === "." || src[i] === "[" || src[i] === "(") fail(`a path ends at "${m![0]}": "${src[i]}" cannot follow it`);
      continue;
    }
    if (c === "'" || c === '"') {
      let j = i + 1, s = "";
      while (j < src.length && src[j] !== c) { if (src[j] === "\\" && j + 1 < src.length) { s += src[j + 1]; j += 2; } else s += src[j++]; }
      if (j >= src.length) fail("words that are opened and never closed");
      out.push({ t: "str", v: s }); i = j + 1; continue;
    }
    const num = /^-?\d+(\.\d+)?/.exec(src.slice(i));
    // a "-" is a number's sign at the start and after an operator; after a value (a path, a number, words, a closing
    // bracket) it is a subtraction
    const last = out.at(-1), afterValue = !!last && (last.t !== "op" || last.v === ")" || last.v === "]");
    if (num && (c !== "-" || !afterValue)) { out.push({ t: "num", v: Number(num[0]) }); i += num[0].length; continue; }
    const op = /^(==|!=|<=|>=|<|>|\(|\)|\[|\]|,|\+|-|\*|\/)/.exec(src.slice(i));
    if (op) { out.push({ t: "op", v: op[0] }); i += op[0].length; continue; }
    const word = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
    if (word) { out.push({ t: "word", v: word[0] }); i += word[0].length; continue; }
    fail(`"${c}" is not part of an expression`);
  }
  return out;
}

/** An expression from its words. Throws an Error that says what an expression may be. */
export function parseExpr(src: string): Expr {
  if (src.length > MAX_EXPR) throw new Error(`an expression is ${MAX_EXPR.toLocaleString("en-US")} characters at most, and this one is ${src.length.toLocaleString("en-US")}`);
  const toks = lex(src);
  let at = 0, depth = 0;
  const fail = (why: string): never => { throw new Error(`${why} in "${src}". An expression is ${OPERATORS}`); };
  const peek = () => toks[at];
  const isOp = (v: string) => peek()?.t === "op" && (peek() as { v: string }).v === v;
  const isWord = (v: string) => peek()?.t === "word" && (peek() as { v: string }).v === v;
  const need = (v: string) => { if (!isOp(v)) fail(`"${v}" is missing`); at++; };
  const or = (): Expr => { let a = and(); while (isWord("or")) { at++; a = { op: "or", a, b: and() }; } return a; };
  const and = (): Expr => { let a = not(); while (isWord("and")) { at++; a = { op: "and", a, b: not() }; } return a; };
  const deeper = <T>(f: () => T): T => { if (++depth > MAX_DEPTH) fail(`it is nested more than ${MAX_DEPTH} deep`); try { return f(); } finally { depth--; } };
  const not = (): Expr => { if (isWord("not")) { at++; return deeper(() => ({ op: "not", a: not() })); } return cmp(); };
  // arithmetic: * and / before + and -, each from left to right, and all of it before a comparison A run of them is
  // held to the same bound as nesting is: each one more is one level deeper in what is written.
  let run = 0;
  const long = () => { if (++run > MAX_DEPTH) fail(`it has more than ${MAX_DEPTH} operations of arithmetic`); };
  const times = (): Expr => { let a = one(); for (let t = peek(); t?.t === "op" && (t.v === "*" || t.v === "/"); t = peek()) { at++; long(); a = deeper(() => ({ op: (t as { v: "*" }).v, a, b: one() })); } return a; };
  const plus = (): Expr => { let a = times(); for (let t = peek(); t?.t === "op" && (t.v === "+" || t.v === "-"); t = peek()) { at++; long(); a = deeper(() => ({ op: (t as { v: "+" }).v, a, b: times() })); } return a; };
  const cmp = (): Expr => {
    const a = plus(), t = peek();
    if (t?.t === "op" && ["==", "!=", "<", "<=", ">", ">="].includes(t.v)) { at++; return { op: t.v as "==", a, b: plus() }; }
    if (t?.t === "word" && (t.v === "in" || t.v === "contains")) { at++; return { op: t.v, a, b: plus() }; }
    return a;
  };
  const one = (): Expr => {
    const t = peek();
    if (!t) return fail("it ends where a value should be");
    at++;
    if (t.t === "num") return { op: "lit", value: t.v };
    if (t.t === "str") return { op: "lit", value: t.v };
    if (t.t === "path") return { op: "path", root: t.root, path: t.path };
    if (t.t === "op" && t.v === "(") { const e = deeper(or); need(")"); return e; }
    if (t.t === "op" && t.v === "[") {
      const items: Expr[] = [];
      if (!isOp("]")) { do { items.push(deeper(or)); } while (isOp(",") && ++at); }
      need("]");
      return { op: "list", items };
    }
    if (t.t === "word") {
      if (t.v === "true" || t.v === "false") return { op: "lit", value: t.v === "true" };
      if (t.v === "null") return { op: "lit", value: null };
      if (t.v === "count" || t.v === "sum" || t.v === "max" || t.v === "min") { need("("); const a = deeper(or); need(")"); return { op: t.v, a }; }
      // days(a, b): the days from the moment a to the moment b
      if (t.v === "days") { need("("); const a = deeper(or); need(","); const b = deeper(or); need(")"); return { op: "days", a, b }; }
      // first(a, b, ...): the first of them that says something
      if (t.v === "first") { need("("); const items: Expr[] = []; do { items.push(deeper(or)); } while (isOp(",") && ++at); need(")"); return { op: "first", items }; }
      return fail(`"${t.v}" is not a word an expression knows`);
    }
    return fail(`"${(t as { v: string }).v}" is not where a value may be`);
  };
  const e = or();
  if (at < toks.length) fail(`"${(peek() as { v?: string | number }).v ?? "$"}" cannot follow what comes before it`);
  return e;
}

/** `s` split at `sep` wherever it is not inside quotes */
function split(s: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "", q = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (q) { cur += c; if (c === "\\" && i + 1 < s.length) cur += s[++i]; else if (c === q) q = ""; continue; }
    if (c === "'" || c === '"') { q = c; cur += c; continue; }
    if (c === sep) { out.push(cur); cur = ""; continue; }
    cur += c;
  }
  out.push(cur);
  return out;
}
const unquote = (s: string): string => { const t = s.trim(); return (t.startsWith("'") && t.endsWith("'")) || (t.startsWith('"') && t.endsWith('"')) ? t.slice(1, -1).replace(/\\(.)/g, "$1") : t; };

/** A formatter call from its words: "round:1", "plural:event:events", "map:live=teal,down=ochre,*=grey". */
export function parseFormat(src: string): Format {
  const [head, ...rest] = split(src, ":");
  const name = head!.trim() as FormatName;
  if (!FORMATS.includes(name)) throw new Error(`"${head!.trim()}" is not a formatter. The formatters are ${FORMATS.join(", ")}`);
  if (name === "map") {
    const table: Record<string, string> = {};
    let other: string | undefined;
    const body = rest.join(":");
    if (!body.trim()) throw new Error(`map needs its table: map:live=teal,down=ochre,*=grey`);
    for (const pair of split(body, ",")) {
      const eq = split(pair, "=");
      if (eq.length !== 2) throw new Error(`map's table is value=value pairs with commas between, not "${pair.trim()}"`);
      const k = unquote(eq[0]!), v = unquote(eq[1]!);
      if (FORBIDDEN.includes(k)) throw new Error(`"${k}" cannot be a value in map's table`);
      if (k === "*") other = v; else table[k] = v;
    }
    return { name, args: [], table, ...(other !== undefined ? { else: other } : {}) };
  }
  const args = rest.map((a) => { const u = unquote(a); return a.trim() !== "" && !/^['"]/.test(a.trim()) && Number.isFinite(Number(a.trim())) ? Number(a.trim()) : u; });
  const takes: Record<Exclude<FormatName, "map">, [number, number]> = { date: [0, 1], time: [0, 0], number: [0, 1], round: [0, 1], bytes: [0, 0], plural: [2, 2], cut: [0, 1], upper: [0, 0], link: [0, 1], auto: [0, 0], band: [3, 3], json: [0, 0], outside: [1, 20], ago: [0, 0], local: [0, 1] };
  const [lo, hi] = takes[name];
  if (args.length < lo || args.length > hi) throw new Error(`${name} takes ${lo === hi ? lo : `${lo} to ${hi}`} argument${hi === 1 ? "" : "s"}, not ${args.length}`);
  if (name === "date" && args.length && !["short", "medium", "long"].includes(String(args[0]))) throw new Error(`date takes short, medium or long, not "${args[0]}"`);
  // A moment in the reader's own zone; the day and the time unless it says which
  if (name === "local" && args.length && !["date", "time", "both"].includes(String(args[0]))) throw new Error(`local takes date, time or both, not "${args[0]}": local alone is the day and the time in the reader's zone`);
  if ((name === "round" || name === "cut" || name === "number") && args.length && typeof args[0] !== "number") throw new Error(`${name} takes a number, not "${args[0]}"`);
  return { name, args };
}

/** A chain of formatters with | between: "round:1|cut:8". */
export function parseFormats(src: string): Format[] {
  const parts = split(src, "|");
  if (parts.length > MAX_FORMATS) throw new Error(`a value goes through ${MAX_FORMATS} formatters at most, and this one through ${parts.length.toLocaleString("en-US")}`);
  return parts.map((f) => parseFormat(f));
}

/** Whether a string is one whole path and nothing else: "$state.kind". */
export const isBinding = (s: string) => /^\$[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)*$/.test(s.trim());

/** Text from a string of a page file: words, with {expression|formatter} where a value goes. "{{" and "}}" are the
 *  braces themselves. `ids`: prose, where a heading may carry its id. */
export function parseText(src: string, ids = false): Text {
  const parts: (string | TextPart)[] = [];
  let words = "";
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (c === "{" && src[i + 1] === "{") { words += "{"; i++; continue; }
    if (c === "}" && src[i + 1] === "}") { words += "}"; i++; continue; }
    if (c === "}") throw new Error(`a "}" with no "{" before it in "${src}" (write }} for the brace itself)`);
    if (c !== "{") { words += c; continue; }
    // in prose, a heading's own id: "## Tiles {#tiles}", words that Markdown reads and never a value
    const id = ids ? /^\{#[A-Za-z0-9][A-Za-z0-9_-]*\}(?=[ \t]*(\n|$))/.exec(src.slice(i))?.[0] : undefined;
    if (id) { words += id; i += id.length - 1; continue; }
    let j = i + 1, q = "";
    for (; j < src.length; j++) { const d = src[j]!; if (q) { if (d === "\\") j++; else if (d === q) q = ""; } else if (d === "'" || d === '"') q = d; else if (d === "}") break; else if (d === "{") throw new Error(`a "{" inside a {value} in "${src}"`); }
    if (j >= src.length) throw new Error(`a "{" that is never closed in "${src}" (write {{ for the brace itself)`);
    const [head, ...fmts] = split(src.slice(i + 1, j), "|");
    if (words) { parts.push(words); words = ""; }
    if (fmts.length > MAX_FORMATS) throw new Error(`a value goes through ${MAX_FORMATS} formatters at most, and this one through ${fmts.length.toLocaleString("en-US")}`);
    parts.push({ expr: parseExpr(head!), formats: fmts.map((f) => parseFormat(f)) });
    i = j;
  }
  if (words) parts.push(words);
  return { kind: "text", parts };
}
