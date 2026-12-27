// A page file read and checked (the app language v0, docs/app-language.md): src/pages/NAME.page.yaml into the typed
// form (src/types/page.ts), or a fault that names the file, the line and, where the page named something the language
// does not have, what it does have. Everything a page may say is checked here, against the widget registry
// (src/registry) for a widget's props, events and what stands inside it, so what reaches the writer (emit.ts) needs
// no second look.
import { Marked, type Token } from "marked";
import { writtenStart } from "../../src/lib/addressrule";
import { OUTSIDE_HOST, OUTSIDE_MOST } from "../../src/lib/outsidehost";
import { EVERY_LEAST, FEED_KEEP, FEED_KEEP_MOST, PING_LEAST, PING_MOST, pingWord } from "../../src/lib/feedrule";
import { REGISTRY, WIDGETS, type PropSpec, type PropType, type WidgetEntry } from "../../src/registry/index";
import type { ColsFrom, ApiSource, Members, StaticSource, Block, DataSource, EachBlock, Expr, FieldForm, FieldsSource, FirstEntry, FirstSource, Format, SeriesSource, LayoutKind, PageFile, PageHead, Query, SetAction, SetValue, StateDef, StateType, StateValue, TableCol, Text, Value, WidgetBlock } from "../../src/types/page";
import { FORBIDDEN, FORMATS, ROOTS, isBinding, parseExpr, parseFormats, parseText } from "./expr";
import { PageFault, allowed } from "./fault";
import { keysTwice, lineMap, type Path } from "./lines";

export const PRIMITIVES = ["page", "data", "state", "layout"] as const;
export const LAYOUTS: readonly LayoutKind[] = ["section", "panel", "split", "stack", "row", "rail"];
export const BLOCKS = ["widget", ...LAYOUTS, "prose", "each", "when"] as const;
export const STATE_TYPES: readonly StateType[] = ["text", "number", "flag", "one-of", "set"];
const CARDS = ["plain", "home", "theme"];
const NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
const FILE = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
/** v0's bounds on a page file: its size, and how deep its maps and lists nest (QA-4: 24 MB of prose compiled, and 1,600
 *  levels took half a minute). Past either, a fault with a line. */
export const MAX_BYTES = 512 * 1024, MAX_NEST = 40;
/** a field of a plain object that is its own: never what every object inherits (toString, valueOf, constructor) */
const own = <T>(o: Readonly<Record<string, T>> | undefined, k: string): T | undefined => (o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
/** a name a source, a state or a parameter may not have: one every object already has, which a lookup by name would find */
const inherited = (n: string) => FORBIDDEN.includes(n) || n in {};
const TONES = (REGISTRY.get("Tag")!.props.tone!.type as { oneOf: readonly string[] }).oneOf;

type Raw = unknown;
type Obj = Record<string, Raw>;
const isObj = (v: Raw): v is Obj => v != null && typeof v === "object" && !Array.isArray(v);
const kindOf = (v: Raw) => (v === null ? "nothing" : Array.isArray(v) ? "a list" : typeof v === "object" ? "a map" : typeof v === "string" ? "words" : typeof v === "boolean" ? "true or false" : `a ${typeof v}`);

/** what an expression gives, as far as the page file alone says */
type Known = "text" | "number" | "flag" | "list" | "any";

interface Ctx {
  file: string;
  at: (p: Path) => number;
  data: Record<string, DataSource>;
  state: Record<string, StateDef>;
  params: string[];
  /** inside an each, a list prop's each, or a table's column: $item is a row */
  item: boolean;
  /** inside a set: what $event carries */
  event?: "text" | "number" | "nothing" | "record";
  /**  the blocks straight inside a Panels, where a Panel may stand */
  panels?: boolean;
}

/**  a Panels' keep name, as components/KeptPanels holds it: the preference's key is desk.<keep> */
export const KEEP = /^[a-z][a-z0-9-]{0,29}$/;
/** the words a value is, where it is written whole in the page file (a literal, or text with no value in it) */
const wholly = (v: Value | undefined): string | number | boolean | null | undefined => v?.kind === "literal" ? v.value
  : v?.kind === "text" && v.parts.every((x) => typeof x === "string") ? (v.parts as string[]).join("") : undefined;

/** One page file's text into the typed form. `file` is its path from the app's root; `name` its name without ".page.yaml". */
export function readPage(source: string, file: string, name: string): PageFile {
  if (!FILE.test(name) || name.length > 40) throw new PageFault(file, 1, `a page file's name is lower-case letters and digits, with single hyphens between them, starting with a letter and 40 characters at most ("events.page.yaml", "slot-track.page.yaml"), not "${name}"`);
  if (source.length > MAX_BYTES) throw new PageFault(file, 1, `a page file is ${MAX_BYTES / 1024} kB at most, and this one is ${Math.round(source.length / 1024).toLocaleString("en-US")} kB: long words belong in a data module or a page of their own`);
  // a file saved with Windows' line ends reads as any other (QA-4: every fault of one was said at line 1)
  const text = source.replace(/\r\n?/g, "\n");
  const at = lineMap(text);
  const fail = (path: Path, what: string): never => { throw new PageFault(file, at(path), what); };
  let doc: Raw;
  try { doc = Bun.YAML.parse(text); } catch (e) { throw new PageFault(file, Number(/line (\d+)/i.exec(String(e))?.[1] ?? 1), `not YAML: ${String(e instanceof Error ? e.message : e).split("\n")[0]}`); }
  // The values as YAML decoded them, walked once before anything reads them: a key no value may have (as it is after
  // decoding, so "__pro\x74o__" is seen for what it is, and prose that says "the prototype: a first cut" is not), a
  // value that holds itself (an alias to its own anchor: a walk of it would never end), and nesting past the bound.
  {
    const above = new Set<object>();
    const walk = (v: Raw, path: (string | number)[]) => {
      if (v === null || typeof v !== "object") return;
      if (above.has(v)) fail(path, `a value holds itself here (a YAML alias to the anchor it is inside): a page file is plain data, with an end`);
      if (path.length > MAX_NEST) fail(path.slice(0, MAX_NEST), `a page file nests ${MAX_NEST} levels at most`);
      above.add(v);
      if (Array.isArray(v)) v.forEach((x, i) => walk(x, [...path, i]));
      else for (const [k, x] of Object.entries(v)) { if (FORBIDDEN.includes(k)) fail([...path, k], `"${k}" cannot be a key in a page file`); walk(x, [...path, k]); }
      above.delete(v);
    };
    walk(doc, []);
  }
  // a key written twice in one map: YAML keeps the last and says nothing, so the first would be lost without a word
  { const [t] = keysTwice(text); if (t) throw new PageFault(file, t.line, `"${t.key}" is written twice in the same map (first on line ${t.first}): a page file says each thing once`); }
  if (!isObj(doc)) throw new PageFault(file, 1, `a page file is a map of ${allowed(PRIMITIVES)}, not ${kindOf(doc)}`);
  for (const k of Object.keys(doc)) if (!(PRIMITIVES as readonly string[]).includes(k)) fail([k], `"${k}" is not a primitive of the app language v0. A page file's own keys are ${allowed(PRIMITIVES)}; inside layout a block is one of ${allowed(BLOCKS)}, and a widget's "on" holds its set`);

  const str = (o: Obj, path: Path, key: string, need = true): string | undefined => {
    const v = o[key];
    if (v === undefined || v === null) { if (need) fail(path, `"${key}" is missing`); return undefined; }
    if (typeof v === "number") return String(v);
    if (typeof v !== "string") fail([...path, key], `"${key}" is words, not ${kindOf(v)}`);
    return v as string;
  };
  const only = (o: Obj, path: Path, keys: readonly string[], what: string) => { for (const k of Object.keys(o)) if (!keys.includes(k)) fail([...path, k], `"${k}" is not something ${what} has. It has ${allowed(keys)}`); };
  // -- members only ----------------------------------------------------------------------------------
  // `members: true`, or the words a signed-out reader is shown: `what` before "comes with an account" ("Seeing the
  // knocks"), `why` the app's own line under it. Words written whole: they are said before any data is read.
  const MEMBERS = `"members" is true, or the words a signed-out reader is shown: { what: Seeing the knocks, why: The store holds whole addresses, so it is behind the account. }`;
  const membersOf = (v: Raw, p: Path): Members => {
    fail(p, `"members" needs a sign-in, and this kit has none: leave it out`);
    if (v === true) return {};
    if (!isObj(v)) fail(p, MEMBERS);
    const o = v as Obj; only(o, p, ["what", "why"], "members");
    const out: Members = {};
    for (const k of ["what", "why"] as const) {
      const w = str(o, p, k, false);
      if (w === undefined) continue;
      if (!w.trim() || w.length > 300) fail([...p, k], `"${k}" is words, 1 to 300 characters`);
      if (/[{}]/.test(w)) fail([...p, k], `"${k}" is words written whole, with no value in braces: it is said before any data is read`);
      out[k] = w;
    }
    return out;
  };
  // -- a feed ---------------------------------------------------------------------------------------- feed: a path on
  // the app's own host, written whole: no scheme, no host, no value, no query, no ".". Under the address rule a value
  // from data has no part in it at all. The page only listens, so there is nothing else to say of the line: no method,
  // no words to send.
  const FEED = `a feed is a websocket on the app's own host and what the page keeps of it: { feed: /api/v1/ws, keep: 50, needs: [title, timestamp], key: id, start: "/api/v1/recent?limit=30", rows: /events }`;
  const OWN_PATH = /^\/(?!\/)[A-Za-z0-9._~-]+(\/[A-Za-z0-9._~-]+)*$/;
  const ownPath = (v: Raw, query: boolean) => typeof v === "string" && !v.split("?")[0]!.split("/").some((x) => x === "." || x === "..") && (query ? /^[^?]*(\?[A-Za-z0-9._~=&-]+)?$/.test(v) && OWN_PATH.test(v.split("?")[0]!) : OWN_PATH.test(v));
  const feedSource = (s: Obj, p: Path): ApiSource => {
    only(s, p, ["feed", "label", "keep", "needs", "key", "start", "rows", "only", "ping", "keys", "time"], "a feed");
    if (!ownPath(s.feed, false)) fail([...p, "feed"], `"feed" is a path on the app's own host, written whole (feed: /api/v1/ws): no scheme, no host, no value of the page's, no query and no ".." in it. ${FEED}`);
    if (s.keep !== undefined && (typeof s.keep !== "number" || !Number.isInteger(s.keep) || s.keep < 1 || s.keep > FEED_KEEP_MOST)) fail([...p, "keep"], `"keep" is how many of the newest messages the list holds, a whole number from 1 to ${FEED_KEEP_MOST} (${FEED_KEEP} when left out)`);
    const fieldNames = (raw: Raw, k: string, what: string): string[] => { const l = Array.isArray(raw) ? raw : [raw]; if (!l.length || !l.every((x) => typeof x === "string" && NAME.test(x) && !inherited(x))) fail([...p, k], what); return l as string[]; };
    const needs = s.needs === undefined ? [] : fieldNames(s.needs, "needs", `"needs" is the fields a message must have, a name or a list of names (needs: [title, timestamp]): one that lacks any is left out and counted`);
    const key = s.key === undefined ? undefined : fieldNames(s.key, "key", `"key" is the one field that tells two messages apart (key: id)`);
    if (key && key.length !== 1) fail([...p, "key"], `"key" is the one field that tells two messages apart (key: id)`);
    const KEYS = `"keys" is what tells two messages apart, tried in order, each a field or several together (keys: [dedup_key, [kind, latitude, longitude, at]])`;
    let keys: (string | string[])[] | undefined;
    if (s.keys !== undefined) {
      if (s.key !== undefined) fail([...p, "keys"], `a feed has "key", the one field, or "keys", several tried in order, not both`);
      if (!Array.isArray(s.keys) || !s.keys.length || s.keys.length > 8) fail([...p, "keys"], KEYS);
      keys = (s.keys as Raw[]).map((k) => { const l = fieldNames(k, "keys", KEYS); return Array.isArray(k) ? l : l[0]!; });
    }
    if (s.time !== undefined && (typeof s.time !== "string" || !NAME.test(s.time) || inherited(s.time))) fail([...p, "time"], `"time" is the one field that holds a message's time (time: timestamp): the list is ordered by it, the newest first`);
    if (s.start !== undefined && !ownPath(s.start, true)) fail([...p, "start"], `"start" is an address on the app's own host read once to fill the list, written whole, with a query where it needs one (start: "/api/v1/recent?limit=30"): no scheme, no host and no value of the page's`);
    if (s.rows !== undefined && (typeof s.rows !== "string" || !/^(\/[^/]+)+$/.test(s.rows) || s.start === undefined)) fail([...p, "rows"], `"rows" is where the list is in what "start" answers, a pointer (rows: /events); it goes with "start"`);
    const label = s.label === undefined ? undefined : str(s, p, "label");
    // which messages are the page's: for each field, a value or a list of them, written here (words, numbers, yes or no)
    const ONLY = `"only" says which messages are the page's, a field and the value or values it may have (only: { type: pulse }, only: { kind: [quake, alert] }); the rest are passed over`;
    let sift: Record<string, (string | number | boolean)[]> | undefined;
    if (s.only !== undefined) {
      if (!isObj(s.only) || !Object.keys(s.only).length || Object.keys(s.only).length > 8) fail([...p, "only"], ONLY);
      sift = {};
      for (const [k, raw] of Object.entries(s.only as Obj)) {
        const l = Array.isArray(raw) ? raw : [raw];
        if (!NAME.test(k) || inherited(k) || !l.length || l.length > 32 || !l.every((x) => (typeof x === "string" && x.length <= 64 && !x.includes("{$")) || (typeof x === "number" && Number.isFinite(x)) || typeof x === "boolean")) fail([...p, "only", k], ONLY);
        sift[k] = l as (string | number | boolean)[];
      }
    }
    // a keep-alive: the one thing a feed sends, a word this page file wrote, as it wrote it
    const PING = `"ping" is a keep-alive for a server that hangs up on a line that says nothing: a fixed word and how many seconds between two, ${PING_LEAST} to ${PING_MOST} (ping: { say: ping, every: 25 }). The word is printable ASCII, 128 characters at the most, with no value in it`;
    let ping: { say: string; every: number } | undefined;
    if (s.ping !== undefined) {
      if (!isObj(s.ping)) fail([...p, "ping"], PING);
      const g = s.ping as Obj;
      only(g, [...p, "ping"], ["say", "every"], "a feed's ping");
      if (!pingWord(g.say)) fail([...p, "ping", "say"], PING);
      if (typeof g.every !== "number" || !Number.isFinite(g.every) || g.every < PING_LEAST || g.every > PING_MOST) fail([...p, "ping", "every"], PING);
      ping = { say: g.say as string, every: g.every as number };
    }
    return { kind: "api", path: { kind: "text", parts: [s.feed as string] }, query: {}, ...(label ? { label } : {}),
      feed: { ...(sift ? { only: sift } : {}), ...(ping ? { ping } : {}), keep: (s.keep as number | undefined) ?? FEED_KEEP, needs, ...(key ? { key: key[0]! } : {}), ...(keys ? { keys } : {}), ...(s.time !== undefined ? { time: s.time as string } : {}), ...(s.start !== undefined ? { start: s.start as string } : {}), ...(s.rows !== undefined ? { rows: s.rows as string } : {}) }, line: at(p) };
  };

  // -- page -----------------------------------------------------------------------------------------------------
  if (!isObj(doc.page)) fail(["page"], `"page" is a map of path, title, description, kicker, index, card, door, hint, after, before, head, lede, found, samples and members`);
  const P = doc.page as Obj;
  only(P, ["page"], ["path", "title", "description", "kicker", "index", "card", "door", "hint", "after", "before", "head", "lede", "found", "samples", "members", "refresh"], "a page");
  const path = str(P, ["page"], "path")!;
  if (!/^\/(?:[A-Za-z0-9_.~-]+|:[A-Za-z_][A-Za-z0-9_]*)?(?:\/(?:[A-Za-z0-9_.~-]+|:[A-Za-z_][A-Za-z0-9_]*))*$/.test(path)) fail(["page", "path"], `a path is "/" then parts of letters, digits, - _ . and ~ with "/" between, a part that starts with ":" being a parameter ("/events/:id"), not "${path}"`);
  const params = path.split("/").filter((s) => s.startsWith(":")).map((s) => s.slice(1));
  if (new Set(params).size !== params.length) fail(["page", "path"], `a path names each parameter once, not "${path}"`);
  for (const p of params) if (inherited(p)) fail(["page", "path"], `"${p}" cannot be a parameter's name`);
  const card = str(P, ["page"], "card", false) ?? "plain";
  if (!CARDS.includes(card)) fail(["page", "card"], `"${card}" is not a card. The cards are ${allowed(CARDS)}`);
  if (P.index !== undefined && typeof P.index !== "boolean") fail(["page", "index"], `"index" is true or false, not ${kindOf(P.index)}`);
  const door = str(P, ["page"], "door", false);
  if (door !== undefined && !/^[a-z][a-z0-9-]*$/.test(door)) fail(["page", "door"], `a door is named by its id (lower-case letters, digits and hyphens), not "${door}"`);
  if (door !== undefined && params.length) fail(["page", "door"], `a page whose path has a parameter (${path}) cannot stand behind a door: the Menu has no value to give it`);
  // its place behind the door: beside one page there, by its address; kit gen holds it to the door's pages
  const beside = (["after", "before"] as const).filter((k) => P[k] !== undefined);
  for (const k of beside) {
    const to = str(P, ["page"], k)!;
    if (door === undefined) fail(["page", k], `"${k}" is the page's place behind its door, and this page names no door`);
    if (beside.length > 1) fail(["page", k], `a page says one place behind its door: "after" or "before", not both`);
    if (!/^\/[^\s?#]*$/.test(to) || to === path) fail(["page", k], `"${k}" is the address of another page behind the same door ("/tags"), not "${to}"`);
  }
  // the title and the description are words, with a parameter of the path where the page puts one ("Slot {$param.id}")
  const headWords = (key: "title" | "description"): Text => {
    const raw = str(P, ["page"], key)!;
    let t: Text;
    try { t = parseText(raw); } catch (e) { return fail(["page", key], e instanceof Error ? e.message : String(e)); }
    for (const part of t.parts) {
      if (typeof part === "string") continue;
      const e = part.expr;
      if (e.op !== "path" || e.root !== "param" || e.path.length !== 1 || part.formats.length) fail(["page", key], `a page's ${key} may carry a parameter of its path and nothing else ({$param.${params[0] ?? "id"}}): it is the page's head, said before any data is read`);
      else if (!params.includes(e.path[0]!)) fail(["page", key], `"$param.${e.path[0]}" names no parameter of this page's path. Its parameters: ${allowed(params)}`);
    }
    return t;
  };
  const head: PageHead = {
    path, params, title: headWords("title"), description: headWords("description"), index: P.index === undefined ? true : (P.index as boolean), card,
    ...(P.kicker != null ? { kicker: str(P, ["page"], "kicker")! } : {}), ...(door !== undefined ? { door } : {}), ...(P.hint != null ? { hint: str(P, ["page"], "hint")! } : {}), ...(beside[0] ? { [beside[0]]: P[beside[0]] as string } : {}),
    ...(P.members !== undefined ? { members: membersOf(P.members, ["page", "members"]) } : {}),
    ...(P.refresh !== undefined ? { refresh: P.refresh === true ? true : fail(["page", "refresh"], `"refresh" is true: a pull at the top of the page reads its api sources again. Left out, a pull loads the page again whole`) } : {}),
  };

  /** a pointer into data (RFC 6901), held to its form and to what it may not step through */
  const pointerOf = (o: Obj, p: Path, key: string, fallback?: string): string | undefined => {
    const ptr = str(o, p, key, false) ?? fallback;
    if (ptr !== undefined && ptr !== "" && !/^(\/[^/]*)+$/.test(ptr)) fail([...p, key], `a pointer is "/" then names with "/" between (RFC 6901: "/kinds/0"), not "${ptr}"`);
    if (ptr?.split("/").some((x) => FORBIDDEN.includes(x))) fail([...p, key], `a pointer may not step through ${allowed(FORBIDDEN)}`);
    return ptr;
  };
  /** a language beside English, by its id */
  const langId = (l: unknown, p: Path): string => { if (typeof l !== "string" || l === "en" || !/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/.test(l)) fail(p, `a language is named by its id in lower case (ja, es, pt-br), and English, the source itself, is not named; not ${JSON.stringify(l)}`); return l as string; };
  const staticSource = (s: Obj, p: Path, keys: readonly string[]): StaticSource => {
    only(s, p, keys, "a source");
    const mod = str(s, p, "static")!, exp = str(s, p, "export")!, ptr = pointerOf(s, p, "pointer");
    if (!/^[A-Za-z0-9_-]+$/.test(mod)) fail([...p, "static"], `a static source names a module in src/data/ by its file's name alone (letters, digits, - and _), not "${mod}": a page file imports nothing else`);
    if (!NAME.test(exp) || FORBIDDEN.includes(exp) || exp === "default") fail([...p, "export"], `"export" is the module's named export (letters, digits and _), not "${exp}"`);
    let lang: StaticSource["lang"];
    if (s.lang !== undefined) {
      const LANGS = `"lang" is the same data in other languages, each a named export of this module (lang: { ja: GAMES_JA }) or a source of its own (lang: { ja: { static: games-ja, export: GAMES } })`;
      if (!isObj(s.lang) || !Object.keys(s.lang).length) fail([...p, "lang"], LANGS);
      lang = {};
      for (const [l, v] of Object.entries(s.lang as Obj)) {
        langId(l, [...p, "lang", l]);
        if (typeof v === "string") { const x = staticSource({ static: mod, export: v }, [...p, "lang", l], ["static", "export"]); lang[l] = { module: x.module, export: x.export, ...(ptr ? { pointer: ptr } : {}) }; continue; }
        if (!isObj(v)) fail([...p, "lang", l], LANGS);
        const x = staticSource(v as Obj, [...p, "lang", l], ["static", "export", "pointer"]);
        lang[l] = { module: x.module, export: x.export, ...((x.pointer ?? ptr) ? { pointer: x.pointer ?? ptr } : {}) };
      }
    }
    return { kind: "static", module: mod, export: exp, ...(ptr ? { pointer: ptr } : {}), ...(lang ? { lang } : {}), line: at(p) };
  };
  const apis: [string, Obj][] = [], froms: [string, Obj][] = [], firsts: [string, Obj][] = [], sortables: [string, Raw, Path][] = [], whens: [string, Raw, Path][] = [], fromData: [string, Expr, Path, string][] = [];

  // -- data -----------------------------------------------------------------------------------------------------
  const data: Record<string, DataSource> = {};
  if (doc.data !== undefined) {
    if (!isObj(doc.data)) fail(["data"], `"data" is a map of named sources`);
    for (const [n, v] of Object.entries(doc.data as Obj)) {
      const p = ["data", n];
      if (!NAME.test(n) || inherited(n)) fail(p, `a source's name is letters, digits and _ ("events"), and not a name every object has, not "${n}"`);
      if (!isObj(v)) fail(p, `a source is a map: { static: a module in src/data, export: its named export, pointer: /a/path }`);
      const s = v as Obj;
      if ("mesh" in s) fail([...p, "mesh"], `"mesh" data is not in v0. A source is static, a named export of a module in src/data/ ({ static: events, export: EVENTS }), or an api one, a GET of an address on the app's own host ({ api: /api/v1/events })`);
      if ("api" in s) { apis.push([n, s]); data[n] = { kind: "api", path: { kind: "text", parts: [] }, query: {}, line: at(p) }; continue; }   // read once the state is: its address may carry one
      // a feed: a websocket on the app's own host, its data the last messages. Everything in it is written in the page
      // file, so it is read here, whole.
      if ("feed" in s) { data[n] = feedSource(s, p); continue; }
      if ("from" in s) { froms.push([n, s]); data[n] = { kind: "from", of: { op: "lit", value: null }, line: at(p) }; continue; }   // read once every source has its name
      if ("first" in s) { firsts.push([n, s]); data[n] = { kind: "first", entries: [], not: [], line: at(p) }; continue; }
      // a record's fields as rows, and one series per numeric field of a list: read with the firsts, in the file's order
      if ("fields" in s) { firsts.push([n, s]); data[n] = { kind: "fields", of: [], keys: [], rest: false, line: at(p) }; continue; }
      if ("series" in s) { firsts.push([n, s]); data[n] = { kind: "series", of: { op: "lit", value: null }, x: [], not: [], line: at(p) }; continue; }
      data[n] = staticSource(s, p, ["static", "export", "pointer", "lang"]);
    }
  }

  // -- state ----------------------------------------------------------------------------------------------------
  const state: Record<string, StateDef> = {};
  if (doc.state !== undefined) {
    if (!isObj(doc.state)) fail(["state"], `"state" is a map of named values`);
    const taken = new Map<string, string>();
    for (const [n, v] of Object.entries(doc.state as Obj)) {
      const p = ["state", n];
      if (!NAME.test(n) || inherited(n)) fail(p, `a state's name is letters, digits and _ ("kind"), and not a name every object has, not "${n}"`);
      if (!isObj(v)) fail(p, `a state is a map: { type: one of ${allowed(STATE_TYPES)}, in: address or local, default: its value at rest }`);
      const s = v as Obj;
      only(s, p, ["type", "in", "param", "default", "options"], "a state");
      const type = str(s, p, "type")! as StateType;
      if (!STATE_TYPES.includes(type)) fail([...p, "type"], `"${type}" is not a type of state. The types are ${allowed(STATE_TYPES)}`);
      const where = str(s, p, "in", false) ?? "address";
      if (where !== "address" && where !== "local") fail([...p, "in"], `a state is kept in the address or is local, not "${where}"`);
      const param = str(s, p, "param", false) ?? n;
      if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(param)) fail([...p, "param"], `a query parameter's name is letters, digits, - and _, not "${param}"`);
      if (where === "local" && s.param !== undefined) fail([...p, "param"], `a local state has no query parameter`);
      let options: string[] | undefined;
      if (s.options !== undefined) {
        if (type !== "one-of" && type !== "set") fail([...p, "options"], `only a one-of and a set have options, not a ${type}`);
        if (!Array.isArray(s.options) || !s.options.length || !s.options.every((o) => (typeof o === "string" || typeof o === "number") && /^[\w.-]{1,80}$/.test(String(o)))) fail([...p, "options"], `"options" is a list of names (letters, digits, . - and _)`);
        options = (s.options as (string | number)[]).map(String);
        if (new Set(options).size !== options.length) fail([...p, "options"], `"options" names each value once`);
      }
      if (type === "one-of" && !options) fail(p, `a one-of needs its options: the values it may take`);
      const d = s.default;
      let def: StateValue;
      if (type === "text") { if (d !== undefined && typeof d !== "string" && typeof d !== "number") fail([...p, "default"], `a text state's default is words, not ${kindOf(d)}`); def = d === undefined ? "" : String(d); }
      else if (type === "number") { if (d !== undefined && typeof d !== "number") fail([...p, "default"], `a number state's default is a number, not ${kindOf(d)}`); def = (d as number | undefined) ?? 0; }
      else if (type === "flag") { if (d !== undefined && typeof d !== "boolean") fail([...p, "default"], `a flag's default is true or false, not ${kindOf(d)}`); def = (d as boolean | undefined) ?? false; }
      else if (type === "one-of") { if (d !== undefined && !options!.includes(String(d))) fail([...p, "default"], `a one-of's default is one of its options (${allowed(options!)}), not ${JSON.stringify(d)}`); def = d === undefined ? options![0]! : String(d); }
      else {
        if (d !== undefined && (!Array.isArray(d) || !d.every((x) => (typeof x === "string" || typeof x === "number") && /^[\w.-]{1,80}$/.test(String(x)) && (!options || options.includes(String(x)))))) fail([...p, "default"], `a set's default is a list of ${options ? `its options (${allowed(options)})` : "names"}`);
        const got = ((d as (string | number)[] | undefined) ?? []).map(String);
        def = options ? options.filter((o) => got.includes(o)) : [...new Set(got)].sort();
      }
      if (where === "address") { const was = taken.get(param); if (was) fail(p, `"${n}" and "${was}" would both be the query parameter "${param}"`); taken.set(param, n); }
      state[n] = { in: where, param, type, ...(options ? { options } : {}), default: def };
    }
  }

  // -- data, the api sources: after the state, which their addresses may carry ---------------------------- Nothing but
  // a GET of an address on the app's own host can be written: there is no method, no host, no header and no body to
  // say. A value in the address is a parameter of the page's path or a state of the page, and the compiled page writes
  // it as one part of the path, so it adds no part, query, scheme or host of its own (lib/pageapi.ts).
  for (const [n, s] of apis) {
    const p: Path = ["data", n];
    only(s, p, ["api", "query", "pointer", "label", "snapshot", "paged", "rows", "total", "when", "every", "within", "must", "members", "lang", "hold", "nudge"], "an api source");
    // read again on a timer: so many seconds after its last read ended, while the page is shown
    if (s.every !== undefined && (typeof s.every !== "number" || !Number.isFinite(s.every) || s.every < EVERY_LEAST || s.every > 86_400)) fail([...p, "every"], `"every" is how many seconds a source waits before it is read again, ${EVERY_LEAST} at the least and a day (86400) at the most: every: 60`);
    if (s.when !== undefined) whens.push([n, s.when, [...p, "when"]]);
    const src = str(s, p, "api")!;
    const t = lines({ file, at } as Ctx, [...p, "api"], () => parseText(src));
    let spoke = false;   // $lang is in its address
    const lit = t.parts.map((x) => (typeof x === "string" ? x : "\u0000")).join("");   // the path's own words, a value's place marked
    if (!lit.startsWith("/") || lit.startsWith("//")) fail([...p, "api"], `an api source is a path on the app's own host, from "/" ("/api/v1/events"), not "${src}": a page reads no other host`);
    if (/[?#]/.test(lit)) fail([...p, "api"], `an api source's path has no "?" and no "#": what follows the path is written under "query" ({ query: { kind: quake } })`);
    // eslint-disable-next-line no-control-regex -- the control characters are the point
    if (/[\\\u0001-\u0020\u007f]/.test(lit) || lit.split("/").some((x) => x === "." || x === "..")) fail([...p, "api"], `an api source's path is plain parts with "/" between: no backslash, no space, and no part that is "." or ".."`);
    const from = (e: Expr, at2: Path, what: string): Expr => {
      if (e.op === "lit" && e.value !== null) return e;
      // a value of another source's data: read once that source has answered, and written as one part of the address like
      // any other. Held to the page's sources once they all have their names (below).
      if (e.op === "path" && e.root === "data" && e.path.length >= 1) { fromData.push([n, e, at2, what]); return e; }
      if (e.op === "path" && e.root === "lang" && !e.path.length) { if (s.lang === undefined) fail(at2, `$lang in an api source's address goes with "lang", the languages the API answers in beside English (lang: [ja]): a reader of another reads the English`); spoke = true; return e; }
      if (e.op !== "path" || (e.root !== "param" && e.root !== "state") || e.path.length !== 1) fail(at2, `${what} is written, or is a parameter of the page's path ($param.id), a state of the page ($state.q) or a value of another source's data ($data.kind.family), and nothing else: no arithmetic, no formatter and no value of a row`);
      const pe = e as { op: "path"; root: "param" | "state"; path: string[] }, name = pe.path[0]!;
      if (pe.root === "param" && !params.includes(name)) fail(at2, `"$param.${name}" names no parameter of this page's path. Its parameters: ${allowed(params)}`);
      if (pe.root === "state") {
        const st = own(state, name);
        if (!st) fail(at2, `"$state.${name}" names no state of this page. Its state: ${allowed(Object.keys(state))}`);
        // a set goes in the query, its picks with commas, as the page's own address has them; in the path it cannot be one
        // part
        if (st!.type === "flag" || (st!.type === "set" && at2[2] !== "query")) fail(at2, `${what} takes a state that is words or a number${at2[2] === "query" ? ", or a set (its picks, with commas)" : ""}, and "${name}" is a ${st!.type}${st!.type === "set" ? `: a set goes in the source's "query" (query: { ${name}: $state.${name} })` : ""}`);
      }
      return e;
    };
    for (const part of t.parts) {
      if (typeof part === "string") continue;
      if (part.formats.length) fail([...p, "api"], `a value in an api source's path is written as it is: no formatter`);
      from(part.expr, [...p, "api"], "a value in an api source's path");
    }
    if (t.parts.some((x, i) => typeof x !== "string" && typeof t.parts[i + 1] !== "string" && i + 1 < t.parts.length)) fail([...p, "api"], `two values in an api source's path have "/" between them`);
    const query: Record<string, Expr> = {};
    if (s.query !== undefined) {
      if (!isObj(s.query)) fail([...p, "query"], `"query" is a map of the address's own keys, each with its value: { kind: quake, q: $state.q }`);
      for (const [k, v] of Object.entries(s.query as Obj)) {
        if (!/^[A-Za-z][A-Za-z0-9_.-]{0,60}$/.test(k)) fail([...p, "query", k], `a query key is letters, digits, . - and _, not "${k}"`);
        if (v !== null && typeof v !== "string" && typeof v !== "number" && typeof v !== "boolean") fail([...p, "query", k], `a query value is written, or is a parameter or a state, not ${kindOf(v)}`);
        const e: Expr = typeof v === "string" && isBinding(v) ? lines({ file, at } as Ctx, [...p, "query", k], () => parseExpr(v)) : { op: "lit", value: v as string | number | boolean };
        query[k] = from(e, [...p, "query", k], `the query value "${k}"`);
      }
    }
    let langs: string[] | undefined;
    if (s.lang !== undefined) {
      if (!Array.isArray(s.lang) || !s.lang.length || new Set(s.lang).size !== s.lang.length) fail([...p, "lang"], `"lang" is the languages the API answers in beside English, each once (lang: [ja, es])`);
      langs = (s.lang as Raw[]).map((l, i) => langId(l, [...p, "lang", i]));
      if (!spoke) fail([...p, "lang"], `"lang" goes with $lang in the source's address, where the language is sent: api: "/api/v1/{$lang}/games", or query: { lang: $lang }`);
    }
    const label = str(s, p, "label", false);
    let snapshot: StaticSource | undefined;
    if (s.snapshot !== undefined) {
      if (!isObj(s.snapshot)) fail([...p, "snapshot"], `a snapshot is a static source, shown until the answer comes: { static: a module in src/data, export: its named export }`);
      snapshot = staticSource(s.snapshot as Obj, [...p, "snapshot"], ["static", "export", "pointer"]);
    }
    let paged: ApiSource["paged"];
    if (s.paged !== undefined) {
      if (!isObj(s.paged)) fail([...p, "paged"], `"paged" is a map: { per: rows a page, page: the state that keeps the page, sort: the state that keeps the order, as: offset or page }`);
      const g = s.paged as Obj, gp: Path = [...p, "paged"];
      only(g, gp, ["per", "page", "sort", "as", "order", "sortable"], "a paged source");
      const stateOf = (key: string, need: boolean, types: readonly StateType[], what: string): string | undefined => {
        const v = g[key];
        if (v === undefined) { if (need) fail(gp, `a paged source needs "${key}": ${what}`); return undefined; }
        const m = typeof v === "string" ? /^\$state\.([A-Za-z_][A-Za-z0-9_]*)$/.exec(v) : null;
        if (!m || !own(state, m[1]!)) fail([...gp, key], `"${key}" is ${what} ($state.${key}), one of this page's. Its state: ${allowed(Object.keys(state))}`);
        const st = state[m![1]!]!;
        if (!types.includes(st.type)) fail([...gp, key], `"${key}" is ${what}: a ${types.join(" or a ")} state, and "${m![1]}" is a ${st.type}`);
        return m![1]!;
      };
      const per = g.per === undefined ? 25 : g.per;
      if (typeof per !== "number" || !Number.isInteger(per) || per < 1 || per > 500) fail([...gp, "per"], `"per" is rows a page: a whole number from 1 to 500`);
      const as = str(g, gp, "as", false) ?? "offset";
      if (as !== "offset" && as !== "page") fail([...gp, "as"], `"as" is how the page is asked for: offset (limit and offset) or page (page and per), not "${as}"`);
      const pageState = stateOf("page", true, ["number"], "the state that keeps the page")!, sortState = stateOf("sort", false, ["text", "one-of"], "the state that keeps the order");
      const order = str(g, gp, "order", false) ?? "signed";
      if (order !== "signed" && order !== "desc") fail([...gp, "order"], `"order" is how the order is sent: signed (sort=-mag for mag, high to low) or desc (sort=mag and desc=true), not "${order}"`);
      if (g.order !== undefined && !sortState) fail([...gp, "order"], `"order" goes with "sort", the state that keeps the order`);
      if (g.sortable !== undefined && !sortState) fail([...gp, "sortable"], `"sortable" goes with "sort", the state that keeps the order`);
      if (g.sortable !== undefined) sortables.push([n, g.sortable, [...gp, "sortable"]]);
      const mine = [...(as === "offset" ? ["limit", "offset", "sort"] : ["page", "per", "sort"]), ...(order === "desc" ? ["desc"] : [])];
      for (const k of Object.keys(query)) if (mine.includes(k)) fail([...p, "query", k], `a paged source writes "${k}" itself (${allowed(mine)}): it is not said under "query" too`);
      if (s.pointer !== undefined) fail([...p, "pointer"], `a paged source has "rows" and "total", pointers to the page's rows and to how many there are in all, and no "pointer"`);
      paged = { per: per as number, page: pageState, ...(sortState ? { sort: sortState } : {}), as: as as "offset" | "page", ...(order === "desc" ? { order: "desc" as const } : {}), rows: pointerOf(s, p, "rows", "/rows") ?? "", total: pointerOf(s, p, "total", "/total") ?? "" };
    } else for (const k of ["rows", "total"]) if (s[k] !== undefined) fail([...p, k], `"${k}" is a paged source's pointer: this source has no "paged"`);
    const ptr = pointerOf(s, p, "pointer");
    if (s.within !== undefined && (typeof s.within !== "number" || !(s.within >= 1 && s.within <= 120))) fail([...p, "within"], `"within" is how many seconds an answer may take before the read has failed, 1 to 120 (30 unless said), not ${JSON.stringify(s.within)}`);
    let must: ApiSource["must"];
    if (s.must !== undefined) {
      const MUST = `"must" is what the answer must hold, by pointers: { has: [/total], rows: [/events] }. "has" is there and not null (an empty list is there); "rows" is a list with at least one row`;
      if (!isObj(s.must)) fail([...p, "must"], MUST);
      const g = s.must as Obj; only(g, [...p, "must"], ["has", "rows"], "a source's must");
      must = {};
      for (const k of ["has", "rows"] as const) {
        if (g[k] === undefined) continue;
        const l = g[k];
        if (!Array.isArray(l) || !l.length || l.length > 32) fail([...p, "must", k], MUST);
        must[k] = (l as unknown[]).map((x, i) => { if (typeof x !== "string") fail([...p, "must", k], MUST); return pointerOf({ [k]: x } as Obj, [...p, "must"], k) ?? fail([...p, "must", k, i], MUST); });
      }
      if (!must.has && !must.rows) fail([...p, "must"], MUST);
    }
    // the list keeps the reader's place while it is read again
    let hold: ApiSource["hold"];
    if (s.hold !== undefined) {
      const HOLD = `"hold" keeps a list still under a reader while the source is read again: { key: id, rows: /lines }. "key" is the field that tells its rows apart, "rows" where the list is in what the source gives (left out, the source is the list)`;
      if (!isObj(s.hold)) fail([...p, "hold"], HOLD);
      const g = s.hold as Obj; only(g, [...p, "hold"], ["key", "rows"], "a source's hold");
      if (typeof g.key !== "string" || !/^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)*$/.test(g.key) || g.key.split(".").some((x) => FORBIDDEN.includes(x))) fail([...p, "hold", "key"], HOLD);
      if (paged) fail([...p, "hold"], `a paged source is a page of a list, and is not held: "hold" goes with a source that is the list`);
      if (s.every === undefined) fail([...p, "hold"], `"hold" goes with "every": a source read once brings no new rows to a reader`);
      hold = { key: (g.key as string).split("."), rows: pointerOf(g, [...p, "hold"], "rows") ?? "" };
    }
    // read again when the app's own server says there is news
    let nudge: string[] | undefined;
    if (s.nudge !== undefined) {
      const NUDGE = `"nudge" is the kinds of message the app's own server sends on the mesh when this source has news, a name or a list of them (nudge: activity): the source is then read again at once`;
      const l = Array.isArray(s.nudge) ? s.nudge : [s.nudge];
      if (!l.length || l.length > 8 || !l.every((x) => typeof x === "string" && /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(x)) || new Set(l).size !== l.length) fail([...p, "nudge"], NUDGE);
      if (s.every === undefined) fail([...p, "nudge"], `"nudge" goes with "every": the timer reads what a dropped line missed (every: 300)`);
      if (s.members === undefined && !head.members) fail([...p, "nudge"], `"nudge" goes with "members", on the source or the page: the mesh is ridden by a reader who is signed in, and a page open to everyone has a feed`);
      nudge = l as string[];
    }
    data[n] = { kind: "api", path: t, query, ...(hold ? { hold } : {}), ...(nudge ? { nudge } : {}), ...(ptr ? { pointer: ptr } : {}), ...(label ? { label } : {}), ...(snapshot ? { snapshot } : {}), ...(paged ? { paged } : {}), ...(typeof s.every === "number" ? { every: s.every } : {}), ...(typeof s.within === "number" ? { within: s.within } : {}), ...(must ? { must } : {}), ...(langs ? { lang: langs } : {}), ...(s.members !== undefined ? { members: membersOf(s.members, [...p, "members"]) } : {}), line: at(p) };
  }

  // a page that pulls to read again reads an api source: with none, a pull loading it again is all there is
  if (head.refresh && !Object.values(data).some((d) => d.kind === "api" && !d.feed)) fail(["page", "refresh"], `"refresh" reads the page's api sources again on a pull, and this page reads none: leave it out, and a pull loads the page again`);
  // a members-only page listens on no feed: its line would open for a reader who is signed out
  if (head.members) for (const [n, d] of Object.entries(data)) if (d.kind === "api" && d.feed) fail(["data", n], `a members-only page listens on no feed: a feed's line opens whoever reads the page. Read it from an api source instead (every: 60, and nudge: with the kind of message the app's server sends when there is news)`);
  const ctx: Ctx = { file, at, data, state, params, item: false };
  /** every expression a first-of-several source reads */
  const inText = (t: Text | undefined): Expr[] => (t ? t.parts.flatMap((x) => (typeof x === "string" ? [] : [x.expr])) : []);
  const firstReads = (d: FirstSource | FieldsSource | SeriesSource): Expr[] => (d.kind === "series" ? [d.of]
    : d.kind === "fields" ? [...d.of, ...d.keys.flatMap((k) => [...inText(k.label), ...inText(k.text), ...(k.when ? [k.when] : [])]), ...(d.hide && !Array.isArray(d.hide) ? [d.hide] : [])]
    : [...d.entries.flatMap((e) => ("keys" in e ? e.of : inText(e.text))), ...d.not]);
  /** the sources an expression names, itself and no further */
  const directBases = (e: Expr): string[] => (e.op === "path" ? (e.root === "data" ? [e.path[0]!] : []) : e.op === "lit" ? [] : e.op === "list" || e.op === "first" ? e.items.flatMap(directBases) : "b" in e ? [...directBases(e.a), ...directBases(e.b)] : directBases(e.a));
  // -- data, the sources made from another's -----------------------------------------------------------
  for (const [n, s] of froms) {
    const p: Path = ["data", n];
    only(s, p, ["from", "where", "key", "all", "columns"], "a source made from another");
    if (s.all !== undefined && (typeof s.all !== "boolean" || s.where === undefined)) fail([...p, "all"], `"all" is true or false, and goes with "where": every item that matches, as a list, where "where" alone is the first of them`);
    const of = expr(s.from, ctx, [...p, "from"]);
    const base = of.op === "path" && of.root === "data" ? own(data, of.path[0]!) : undefined;
    if (!base) fail([...p, "from"], `"from" is another source's data ($data.kinds, or a part of it: $data.kinds.list)`);
    // or a list made from another by "from", written above this one (rows by their columns, or every match): the fixes of
    // a track that have a wind. One picked item is still not picked from again. A list written below is not read yet, so
    // it is neither kind of list here, and is refused like any other.
    if (base!.kind === "from" && (base!.columns || base!.all)) { /* read already: its own base is a source that is read */ }
    else if (base!.kind !== "static" && base!.kind !== "api") fail([...p, "from"], `"from" names a source that is read (static or api), not one made from another: "${(of as { path: string[] }).path[0]}" is`);
    // the rows of a list by the names of their places: a track whose fixes are lists, beside its track_columns
    if (s.columns !== undefined) {
      if (s.where !== undefined || s.key !== undefined) fail([...p, "columns"], `"columns" goes alone: it names the places of rows that are lists ({ from: $data.slot.track, columns: $data.slot.track_columns }), and "where" or "key" picks from a source that already has names`);
      data[n] = { kind: "from", of, columns: expr(s.columns, ctx, [...p, "columns"]), line: at(p) };
      continue;
    }
    if ((s.where === undefined) === (s.key === undefined)) fail(p, `a source made from another says which part of it: "where" (the first item of a list that matches: where: $item.kind == $param.kind) or "key" (the entry of a map under a name: key: $param.kind), one of the two`);
    data[n] = { kind: "from", of, ...(s.where !== undefined ? { where: expr(s.where, { ...ctx, item: true }, [...p, "where"]) } : { key: expr(s.key, ctx, [...p, "key"]) }), ...(s.all === true ? { all: true } : {}), line: at(p) };
  }
  // a paged source's sortable keys come from data, which may be another source's: never its own answer's, which is
  // not there until the address that carries the order has been asked
  const basesOf = (e: Expr): string[] => (e.op === "path" ? (e.root === "data" ? [e.path[0]!] : []) : e.op === "lit" ? [] : e.op === "list" || e.op === "first" ? e.items.flatMap(basesOf) : "b" in e ? [...basesOf(e.a), ...basesOf(e.b)] : basesOf(e.a))
    .flatMap((x) => { const d = data[x]; return d?.kind === "from" ? [x, ...basesOf(d.of), ...(d.columns ? basesOf(d.columns) : [])] : d?.kind === "first" || d?.kind === "fields" || d?.kind === "series" ? [x, ...firstReads(d).flatMap(basesOf)] : [x]; });
  // -- data, the first of several that says something ---------------------------------------------------- A slot's
  // name is the first of thirteen keys it has, in its summary and then its dossier; one with none, or whose name is its
  // id again, is named by its kind and when it was. Entries are tried in order. One is a key of a record ({ keys, of
  // }), or words, which are passed over unless every value in them is there. A value that is one of "not" is passed
  // over too. It reads the sources above it, so no two of them can rest on each other.
  const FIRST = `a source that is the first of several: { first: [ { keys: [name, title], of: [$data.slot.summary, $data.slot.dossier] }, "{$data.kind.display_name}, {$data.slot.start_utc|date}" ], not: [$param.slot] }`;
  const isFirst = new Set<string>();
  /** a source made from others reads the sources above it, and never itself */
  const above = (n: string, p: Path, made: FirstSource | FieldsSource | SeriesSource, what: string) => {
    for (const e of firstReads(made)) for (const b of directBases(e)) {
      if (b === n) fail(p, `a source cannot be made from itself ($data.${n})`);
      const k = data[b]?.kind;
      if ((k === "first" || k === "fields" || k === "series") && !isFirst.has(b)) fail(p, `"${n}" reads "${b}", which is written below it: ${what} reads the sources above it`);
    }
    data[n] = made; isFirst.add(n);
  };
  const names = (raw: Raw, p: Path, what: string, pattern = false): string[] => {
    const l = Array.isArray(raw) ? raw : [raw];
    if (!l.length || !l.every((x) => typeof x === "string" && (pattern ? /^[A-Za-z0-9_*]+$/ : NAME).test(x) && !inherited(x))) fail(p, what);
    return l as string[];
  };
  const labelsOf = (raw: Raw, p: Path, values = false): Record<string, string> => {
    if (!isObj(raw) || !Object.entries(raw).every(([k, v]) => (values || NAME.test(k)) && !inherited(k) && (typeof v === "string" || typeof v === "number"))) fail(p, `"labels" is a map of a field's name to its words ({ start_utc: Started, depth_km: Depth })`);
    return Object.fromEntries(Object.entries(raw as Obj).map(([k, v]) => [k, String(v)]));
  };
  const count = (raw: Raw, p: Path): number => { if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 1) fail(p, `"limit" is how many at most, a whole number of 1 or more`); return raw as number; };
  for (const [n, s] of firsts) {
    const p: Path = ["data", n];
    // -- a record's fields as rows: a slot's facts, each with its own form; the rest of its record
    if ("fields" in s) {
      const FIELDS = `a source of a record's fields: { fields: [$data.slot.summary, $data.slot.dossier], keys: [ { key: depth_km, label: Depth, text: "{$item.value|number} km" } ], limit: 4 }, or with "rest: true" every field`;
      only(s, p, ["fields", "keys", "rest", "hide", "labels", "limit", "nested"], "a source of a record's fields");
      if (s.nested !== undefined && (typeof s.nested !== "boolean" || (s.nested && s.keys !== undefined))) fail([...p, "nested"], `"nested" is true or false: true gives the records inside the record, each with its own fields as rows, for a fold a record. It goes without "keys"`);
      const recs = Array.isArray(s.fields) ? s.fields : [s.fields];
      if (!recs.length || !recs.every((x) => typeof x === "string" && isBinding(x))) fail([...p, "fields"], `"fields" is the record whose fields are the rows ($data.slot.dossier), or a list of records laid over each other, a later one's field over an earlier one's. ${FIELDS}`);
      if (s.rest !== undefined && typeof s.rest !== "boolean") fail([...p, "rest"], `"rest" is true or false: true gives every field of the record, in the record's own order`);
      if (s.keys !== undefined && (!Array.isArray(s.keys) || !s.keys.length)) fail([...p, "keys"], `"keys" is a list of fields and how each is said. ${FIELDS}`);
      if (s.keys === undefined && s.rest !== true && s.nested !== true) fail(p, `a source of a record's fields says which: "keys", "rest: true", or both. ${FIELDS}`);
      const inner: Ctx = { ...ctx, item: true };
      const keys: FieldForm[] = ((s.keys ?? []) as Raw[]).map((x, i) => {
        const kp: Path = [...p, "keys", i];
        if (typeof x === "string") return { key: names(x, kp, `a field is named by its name (depth_km) or a pattern with * (*_id)`, true) };
        if (!isObj(x)) fail(kp, `an entry of "keys" is a field's name, or a map of key, label, text, when and zero, not ${kindOf(x)}`);
        const o = x as Obj;
        only(o, kp, ["key", "label", "text", "when", "zero"], "an entry of keys");
        if (o.zero !== undefined && typeof o.zero !== "boolean") fail([...kp, "zero"], `"zero" is true or false: false leaves a 0 out (a count of nothing, not a measured zero)`);
        return { key: names(o.key, [...kp, "key"], `"key" is the field this entry is for: its name (depth_km), a pattern with * (*_id), or a list of them`, true),
          ...(o.label !== undefined ? { label: words(o.label, inner, [...kp, "label"]) } : {}), ...(o.text !== undefined ? { text: words(o.text, inner, [...kp, "text"]) } : {}),
          ...(o.when !== undefined ? { when: expr(o.when, inner, [...kp, "when"]) } : {}), ...(o.zero === false ? { zero: false } : {}) };
      });
      const hide = s.hide === undefined ? undefined : typeof s.hide === "string" && isBinding(s.hide) ? expr(s.hide, ctx, [...p, "hide"]) : names(s.hide, [...p, "hide"], `"hide" is the fields that are never rows: a list of names ([kind, slot_id]) or a list from data ($data.hidden)`);
      above(n, p, { kind: "fields", of: recs.map((x, i) => expr(x, ctx, [...p, "fields", i])), keys, rest: s.rest === true, ...(s.nested === true ? { nested: true } : {}), ...(hide !== undefined ? { hide } : {}), ...(s.labels !== undefined ? { labels: labelsOf(s.labels, [...p, "labels"]) } : {}), ...(s.limit !== undefined ? { limit: count(s.limit, [...p, "limit"]) } : {}), line: at(p) }, "a source of a record's fields");
      continue;
    }
    // -- one series per numeric field of a list: what a Plot takes, a missing reading a gap
    if ("series" in s) {
      const SERIES = `a source of series: { series: $data.track, x: [time_utc, date], not: [lat, lon, "*_id"], limit: 3 }`;
      only(s, p, ["series", "x", "not", "only", "labels", "limit", "by", ...(s.by === undefined ? [] : ["y", "label", "id", "as"])], "a source of series");
      if (typeof s.series !== "string" || !isBinding(s.series)) fail([...p, "series"], `"series" is the list of rows the series are read from ($data.track). ${SERIES}`);
      if (s.x === undefined) fail(p, `a source of series says which field is a row's x: "x", a field's name or a list of them tried in order. ${SERIES}`);
      // rows grouped by a field
      const BY = `rows grouped into series: { series: $data.runs, by: mark, x: predicted, y: measured, label: name, id: id, as: points }: one series for each value of "by", a point for each row`;
      const one = (k: string): string => { const v = s[k]; return typeof v === "string" && !v.includes("*") ? names(v, [...p, k], `"${k}" is one field's name. ${BY}`)[0]! : fail([...p, k], `"${k}" is one field's name. ${BY}`); };
      if (s.by !== undefined) {
        if (s.y === undefined) fail(p, `a source of series with "by" says which field is a point's y. ${BY}`);
        if (s.not !== undefined) fail([...p, "not"], `"not" names fields that are no series; with "by" a series is a value of "${String(s.by)}": "only" lists the values to draw. ${BY}`);
        if (s.as !== undefined && s.as !== "points" && s.as !== "line") fail([...p, "as"], `"as" is points (left out, points) or line. ${BY}`);
        if (s.only !== undefined && (!Array.isArray(s.only) || !s.only.length || !s.only.every((v) => typeof v === "string" || typeof v === "number"))) fail([...p, "only"], `with "by", "only" is the list of values that are series, in order (only: [loss, speed])`);
      }
      const by = s.by === undefined ? {} : { by: { field: one("by"), y: one("y"), ...(s.label !== undefined ? { label: one("label") } : {}), ...(s.id !== undefined ? { id: one("id") } : {}), as: (s.as ?? "points") as "points" | "line" } };
      above(n, p, { kind: "series", ...by, of: expr(s.series, ctx, [...p, "series"]), x: names(s.x, [...p, "x"], `"x" is the field that is a row's x, or a list of them tried in order (x: [time_utc, date])`),
        not: s.not === undefined ? [] : names(s.not, [...p, "not"], `"not" is the fields that are no series: names, or patterns with * (not: [lat, lon, "*_id"])`, true),
        ...(s.only !== undefined && s.by !== undefined ? { only: (s.only as (string | number)[]).map(String) } : s.only !== undefined ? { only: names(s.only, [...p, "only"], `"only" is the fields that are series, in order (only: [wind_kt, pressure_mb])`) } : {}),
        ...(s.labels !== undefined ? { labels: labelsOf(s.labels, [...p, "labels"], s.by !== undefined) } : {}), ...(s.limit !== undefined ? { limit: count(s.limit, [...p, "limit"]) } : {}), line: at(p) }, "a source of series");
      continue;
    }
    only(s, p, ["first", "not"], "a source that is the first of several");
    if (!Array.isArray(s.first) || !s.first.length) fail([...p, "first"], `"first" is a list of what to try, in order. ${FIRST}`);
    const entries: FirstEntry[] = (s.first as Raw[]).map((x, i) => {
      const ep: Path = [...p, "first", i];
      if (isObj(x)) {
        only(x, ep, ["keys", "of"], "an entry of keys");
        const keys = Array.isArray(x.keys) ? x.keys : [x.keys], of = Array.isArray(x.of) ? x.of : [x.of];
        if (!keys.length || !keys.every((k) => typeof k === "string" && NAME.test(k) && !inherited(k))) fail([...ep, "keys"], `"keys" is a field's name or a list of them, tried in order (keys: [name, title, site_name])`);
        if (!of.length || !of.every((o) => typeof o === "string" && isBinding(o))) fail([...ep, "of"], `"of" is the record the keys are read from, or a list of records tried in order (of: [$data.slot.summary, $data.slot.dossier])`);
        return { keys: keys as string[], of: of.map((o, j) => expr(o, ctx, [...ep, "of", j])) };
      }
      if (typeof x !== "string" && typeof x !== "number") fail(ep, `an entry is a value ($data.slot.name), words with values ("{$data.kind.display_name}, {$data.slot.start_utc|date}") or { keys, of }, not ${kindOf(x)}`);
      return { text: typeof x === "string" && isBinding(x) ? { kind: "text", parts: [{ expr: expr(x, ctx, ep), formats: [] }] } : words(x, ctx, ep) };
    });
    if (s.not !== undefined && (!Array.isArray(s.not) || !s.not.every((x) => typeof x === "string" || typeof x === "number"))) fail([...p, "not"], `"not" is a list of values that are no name: words as they are (UNNAMED) or a value of the page ($param.slot)`);
    const not: Expr[] = ((s.not ?? []) as (string | number)[]).map((x, i) => (typeof x === "string" && isBinding(x) ? expr(x, ctx, [...p, "not", i]) : { op: "lit", value: x }));
    above(n, p, { kind: "first", entries, not, line: at(p) }, "a source that is the first of several");
  }
  for (const [n, raw, sp] of sortables) {
    const e = expr(raw, ctx, sp);
    if (basesOf(e).includes(n)) fail(sp, `"sortable" is read before this source is asked, so it cannot come from its own answer ($data.${n}): take it from another source (the list of kinds), or give the table "sortable" instead, which is read once the rows are here`);
    for (const b of basesOf(e)) { const d = data[b]; if (d?.kind === "api" && (d.paged?.sortable || whens.some(([w]) => w === b))) fail(sp, `"sortable" comes from "${b}", which itself waits on another source: one step is as far as it goes`); }
    (data[n] as ApiSource).paged!.sortable = e;
  }
  // a value of another source's data in a source's address: never its own answer's, and one step
  for (const [n, e, ap, what] of fromData) {
    known(e, ctx, ap);
    if (basesOf(e).includes(n)) fail(ap, `${what} is read before the source is asked, so it cannot come from the source's own answer ($data.${n})`);
    for (const b of basesOf(e)) { const d = data[b]; if (d?.kind === "api" && b !== n && (d.when || d.paged?.sortable || fromData.some(([m]) => m === b))) fail(ap, `${what} comes from "${b}", which itself waits on another source: one step is as far as it goes`); }
  }
  // a source's own condition: it is asked only while this is so. Like the sortable keys it is read before the source is
  // asked, so it rests on other sources, never on its own answer; and a chain of them is one step long.
  for (const [n, raw, wp] of whens) {
    const e = expr(raw, ctx, wp);
    if (basesOf(e).includes(n)) fail(wp, `a source's "when" is read before the source is asked, so it cannot read the source's own answer ($data.${n}): it reads the page's parameters, its state, and other sources`);
    for (const b of basesOf(e)) { const d = data[b]; if (d?.kind === "api" && (d.when || d.paged?.sortable) && b !== n) fail(wp, `"when" reads "${b}", which itself waits on another source: one step is as far as it goes`); }
    (data[n] as ApiSource).when = e;
  }
  // -- page, what it says once its data is here ---------------------------------------------------------- A parameter
  // page's tab said "The eq roster" for ever, and an id nothing has was a page with a line of the kit's under its own
  // name, which a search engine could list. `head` is the name and the description from the data;
  // `lede` the line a reader sees where it is not the description; `found` what must be so for the page to be there.
  {
    const dataWords = (raw: Raw, p: Path): Text => words(raw, ctx, p);   // words, not a place that draws: a link is refused there
    if (P.head !== undefined) {
      if (!isObj(P.head)) fail(["page", "head"], `"head" is the page's name and description once its data is here: { title: "{$data.kind.display_name}", description: ... }`);
      const H = P.head as Obj;
      only(H, ["page", "head"], ["title", "description", "index", "tab"], "a page's head");
      if (H.title === undefined && H.description === undefined && H.index === undefined && H.tab === undefined) fail(["page", "head"], `"head" says a title, a description, or both`);
      head.said = { ...(H.index !== undefined ? { index: expr(H.index, ctx, ["page", "head", "index"]) } : {}), ...(H.tab !== undefined ? { tab: dataWords(H.tab, ["page", "head", "tab"]) } : {}), ...(H.title !== undefined ? { title: dataWords(H.title, ["page", "head", "title"]) } : {}), ...(H.description !== undefined ? { description: dataWords(H.description, ["page", "head", "description"]) } : {}) };
    }
    if (P.lede !== undefined) head.lede = dataWords(P.lede, ["page", "lede"]);
    if (P.found !== undefined) head.found = expr(P.found, ctx, ["page", "found"]);
    if (P.samples !== undefined) {
      if (!params.length) fail(["page", "samples"], `"samples" are addresses of a page whose path has a parameter, for kit check to open: ${path} has none, and is opened as it is`);
      if (!Array.isArray(P.samples) || !P.samples.length || !P.samples.every((x) => typeof x === "string")) fail(["page", "samples"], `"samples" is a list of addresses of this page: [${path.replace(/:[A-Za-z_][A-Za-z0-9_]*/g, "one")}]`);
      const want = path.split("/");
      (P.samples as string[]).forEach((x, i) => {
        const got = x.split("/");
        if (!/^\/[A-Za-z0-9_.~%:@!$&'()*+,;=/-]*$/.test(x) || x.includes("//") || got.length !== want.length || !want.every((w, k) => (w.startsWith(":") ? got[k] !== "" && got[k] !== "." && got[k] !== ".." : w === got[k]))) fail(["page", "samples", i], `"${x}" is not an address of this page: one is ${path} with a value where each parameter is`);
      });
      if (new Set(P.samples as string[]).size !== (P.samples as string[]).length) fail(["page", "samples"], `"samples" names each address once`);
      head.samples = P.samples as string[];
    }
  }
  if (!Array.isArray(doc.layout)) fail(["layout"], `"layout" is a list of blocks: ${allowed(BLOCKS)}`);
  const layout = (doc.layout as Raw[]).map((b, i) => block(b, ["layout", i], ctx));
  return { name, file, page: head, data, state, layout };
}

// ---------------------------------------------------------------------------------------------------------------
// expressions and text, held to what the page declares
// ---------------------------------------------------------------------------------------------------------------

function fault(ctx: Ctx, path: Path, what: string): never { throw new PageFault(ctx.file, ctx.at(path), what); }
const lines = <T>(ctx: Ctx, path: Path, f: () => T): T => { try { return f(); } catch (e) { if (e instanceof PageFault) throw e; return fault(ctx, path, e instanceof Error ? e.message : String(e)); } };

/** an expression's paths held to the page's own data, state and parameters; what it gives */
function known(e: Expr, ctx: Ctx, path: Path): Known {
  switch (e.op) {
    case "lit": return typeof e.value === "number" ? "number" : typeof e.value === "boolean" ? "flag" : e.value === null ? "any" : "text";
    case "list": e.items.forEach((x) => known(x, ctx, path)); return "list";
    case "first": e.items.forEach((x) => known(x, ctx, path)); return "any";
    case "not": known(e.a, ctx, path); return "flag";
    case "count": case "sum": known(e.a, ctx, path); return "number";
    case "max": case "min": known(e.a, ctx, path); return "any";   // a number, or a moment where the list holds moments
    case "days": known(e.a, ctx, path); known(e.b, ctx, path); return "number";
    case "+": case "-": case "*": case "/": {
      // numbers only: words, a list or true and false on either side is a fault with its line, not a blank at run time
      for (const side of [e.a, e.b]) { const k = known(side, ctx, path); if (k !== "number" && k !== "any") fault(ctx, path, `"${e.op}" works on numbers, and one side of it is ${k === "text" ? "words" : k === "list" ? "a list" : "true or false"}`); }
      return "number";
    }
    case "path": {
      const [first] = e.path;
      if (e.root === "data") {
        if (!first || !own(ctx.data, first)) fault(ctx, path, `${first ? `"$data.${first}"` : `"$data"`} names no source of this page. Its data: ${allowed(Object.keys(ctx.data))}`);
        return "any";
      }
      if (e.root === "state") {
        if (!first || !own(ctx.state, first)) fault(ctx, path, `${first ? `"$state.${first}"` : `"$state"`} names no state of this page. Its state: ${allowed(Object.keys(ctx.state))}`);
        if (e.path.length > 1) fault(ctx, path, `"$state.${e.path.join(".")}" reaches inside a state; a state is read whole`);
        const t = ctx.state[first!]!.type;
        return t === "number" ? "number" : t === "flag" ? "flag" : t === "set" ? "list" : "text";
      }
      if (e.root === "param") {
        if (e.path.length !== 1 || !ctx.params.includes(first!)) fault(ctx, path, `"$param${first ? `.${e.path.join(".")}` : ""}" names no parameter of this page's path. Its parameters: ${allowed(ctx.params)}`);
        return "text";
      }
      if (e.root === "item") { if (!ctx.item) fault(ctx, path, `"$item" is an item of a list: it is read inside an each, a list prop's each, or a table's column`); return "any"; }
      // the language the page is read in
      if (e.root === "lang") { if (e.path.length) fault(ctx, path, `"$lang" is the language the page is read in ("ja"), read whole`); return "text"; }
      // when the page itself last read a source: an api source of this page, named whole, a moment
      if (e.root === "read") {
        const d = first ? own(ctx.data, first) : undefined;
        if (!d || e.path.length !== 1 || d.kind !== "api" || d.feed) fault(ctx, path, `"$read" is when the page last read one of its api sources, named whole ("$read.knocks"). ${first && d && d.kind === "api" && d.feed ? `"${first}" is a feed, which is heard, not read` : `Its api sources: ${allowed(Object.entries(ctx.data).filter(([, x]) => x.kind === "api" && !x.feed).map(([n]) => n))}`}`);
        return "text";
      }
      if (!ctx.event || ctx.event === "nothing") fault(ctx, path, ctx.event ? `this event carries nothing, so there is no "$event" to read` : `"$event" is what an event carries: it is read inside a set`);
      if (ctx.event === "record") { if (e.path.length !== 1) fault(ctx, path, `this event carries a record: one field of it is read ("$event.id")`); return "any"; }
      if (e.path.length) fault(ctx, path, `"$event" is read whole`);
      return ctx.event === "number" ? "number" : "text";
    }
    default: known(e.a, ctx, path); known(e.b, ctx, path); return "flag";
  }
}
function expr(src: Raw, ctx: Ctx, path: Path): Expr {
  if (typeof src === "number" || typeof src === "boolean") return { op: "lit", value: src };
  if (typeof src !== "string") fault(ctx, path, `an expression is written as words, not ${kindOf(src)}`);
  const e = lines(ctx, path, () => parseExpr(src as string));
  known(e, ctx, path);
  return e;
}
/** text's values held to the page, and its formatters to what they may follow; what it gives */
function checkText(t: Text, ctx: Ctx, path: Path, node: boolean): void {
  for (const p of t.parts) {
    if (typeof p === "string") continue;
    known(p.expr, ctx, path);
    p.formats.forEach((f, i) => {
      if (f.name === "link" && !node) fault(ctx, path, `"link" makes a link, which only a place that draws (a widget's own words, a table's cell) can hold; here it would be words`);
      if (f.name === "link" && i !== p.formats.length - 1) fault(ctx, path, `"link" is the last formatter of a value: nothing can follow a link`);
      // an outside link from a value, where a place draws: the hosts it may point to, each written whole
      if (f.name === "outside") {
        if (!node) fault(ctx, path, `"outside" makes a link, which only a place that draws (a widget's own words, a table's caption) can hold; here it would be words`);
        if (i !== p.formats.length - 1) fault(ctx, path, `"outside" is the last formatter of a value: nothing can follow a link`);
        for (const h of f.args) if (typeof h !== "string" || !OUTSIDE_HOST.test(h)) fault(ctx, path, `"outside" lists the hosts the value may point to, each written whole in plain lower-case letters ({$item.url|outside:earthquake.usgs.gov:echo.epa.gov}), not ${JSON.stringify(h)}`);
        if (new Set(f.args).size !== f.args.length) fault(ctx, path, `"outside" names each host once`);
      }
    });
  }
}
function words(src: Raw, ctx: Ctx, path: Path, node = false, ids = false): Text {
  if (typeof src === "number") return { kind: "text", parts: [String(src)] };
  if (typeof src !== "string") fault(ctx, path, `words are expected here, not ${kindOf(src)}`);
  // nothing but a binding, with no braces, was printed as it is written ("$item.name"), and nothing said so
  const bare = (src as string).trim();
  if (isBinding(bare) && (ROOTS as readonly string[]).includes(bare.slice(1).split(".")[0]!)) fault(ctx, path, `"${bare}" here is words, and would be shown as it is written: a value among words goes in braces ("{${bare}}")`);
  const t = lines(ctx, path, () => parseText(src as string, ids));
  checkText(t, ctx, path, node);
  return t;
}
function formats(src: Raw, ctx: Ctx, path: Path, node: boolean): Format[] {
  if (typeof src !== "string") fault(ctx, path, `a formatter is written as words ("round:1"), not ${kindOf(src)}. The formatters are ${allowed(FORMATS)}`);
  const f = lines(ctx, path, () => parseFormats(src as string));
  f.forEach((x, i) => { if (x.name === "link" && (!node || i !== f.length - 1)) fault(ctx, path, `"link" is not a cell's formatter: a cell that links says "link:" and where to`); });
  return f;
}
function sortOf(src: Raw, ctx: Ctx, path: Path): Query["sort"] {
  const one = (s: Raw) => {
    if (typeof s !== "string" || !/^-?[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)*$/.test(s)) fault(ctx, path, `a sort is a field's name, with "-" before it for high to low ("-time"), or a list of them; not ${JSON.stringify(s)}`);
    const desc = (s as string).startsWith("-"), field = (s as string).replace(/^-/, "").split(".");
    if (field.some((x) => FORBIDDEN.includes(x))) fault(ctx, path, `a sort may not step through ${allowed(FORBIDDEN)}`);
    return { field, desc };
  };
  return Array.isArray(src) ? src.map(one) : [one(src)];
}
function query(o: Obj, ctx: Ctx, path: Path): Query {
  const of = expr(o.each, ctx, [...path, "each"]);
  const inner = { ...ctx, item: true };
  return {
    of,
    ...(o.where !== undefined ? { where: expr(o.where, inner, [...path, "where"]) } : {}),
    ...(o.sort !== undefined ? { sort: sortOf(o.sort, ctx, [...path, "sort"]) } : {}),
    ...(o.limit !== undefined ? { limit: expr(o.limit, ctx, [...path, "limit"]) } : {}),
    ...(o.thin !== undefined ? { thin: expr(o.thin, ctx, [...path, "thin"]) } : {}),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// a prop's value, held to its type in the registry
// ---------------------------------------------------------------------------------------------------------------

const typeWords = (t: PropType): string =>
  typeof t === "string" ? ({ text: "words", number: "a number", flag: "true or false", node: "words", address: "an address", pair: "two words, one and many ([event, events])", name: "a name", "number-pair": "two numbers ([-119.8, 39.5])", value: "a number or words", said: "a number or words", moment: "a date as words, or a number", data: "a value of the page's, whole ($data.model.description)", "own-path": "an address on the app's own API (/api/v1/projects/{$param.id}/notebook)" } as Record<string, string>)[t]!
  : "map" in t ? `a map keyed by name, each ${typeWords(t.map)}`
  : "oneOf" in t ? `one of ${t.oneOf.join(", ")}` : "list" in t ? `a list of ${typeof t.list === "string" || !("record" in t.list) ? typeWords(t.list) : "maps"}` : `a map of ${Object.keys(t.record).join(", ")}`;
const SAFE_START = /^(https?:\/\/|mailto:|#|\/(?!\/))/i;
/** An address written in a page file that a reader may be sent to: one in this site, or an http, https or mailto one,
 *  with no backslash and no control character in it (a browser reads "/\\host" as "//host", another site: QA-4). */
// eslint-disable-next-line no-control-regex -- the control characters are the point
const SAFE_ADDRESS = { test: (s: string) => SAFE_START.test(s) && !/[\\\u0000-\u001f\u007f]/.test(s) };

/** An address with a value in it is held by where it begins (lib/addressrule): what the page file wrote
 *  before the first value is a path of this site, or a scheme, a whole host and the "/", "?" or "#" after it. A value
 *  where the host is, or straight after it, is refused here; one that is the whole address is held when the page is
 *  drawn. An address with no value in it is as the page file wrote it. */
/** the widgets whose addresses from data a page file may open to listed hosts: each draws a link, none a picture */
const OUTSIDE_WIDGETS = ["Band", "SourceChip", "Provenance", "GeoMap", "Graph"];
const NOT_HELD = `a value stands in an address's path, query or fragment: after a path of this site the page file writes ("/dex/{$item.id}"), or after a scheme, a whole host and a "/", "?" or "#" that it writes ("https://example.org/x/{$item.id}"). Not where the host is, and not straight after it`;
function heldStart(t: Text, ctx: Ctx, path: Path, what: string): void {
  if (!t.parts.some((x) => typeof x !== "string")) return;
  const first = t.parts[0];
  if (typeof first !== "string" || writtenStart(first) === null) fault(ctx, path, `${what} with a value in it is not held: ${NOT_HELD}`);
}
/** Prose is Markdown: every link and picture in it that a value has a part in is held the same way. The
 *  prose is read as Markdown with a stand-in where each value goes; a link written out, a bare address and a link by
 *  reference are all found so. */
const STAND_IN = "kv\u{10FF5F}kv";
const proseMarked = new Marked({ gfm: true });
function proseAddresses(t: Text, ctx: Ctx, path: Path): void {
  if (!t.parts.some((x) => typeof x !== "string")) return;
  const src = t.parts.map((x) => (typeof x === "string" ? x : STAND_IN)).join("");
  const walk = (tokens: Token[] | undefined): void => {
    for (const k of tokens ?? []) {
      if ((k.type === "link" || k.type === "image") && typeof (k as { href?: unknown }).href === "string") {
        const href = (k as { href: string }).href, at = href.indexOf(STAND_IN);
        if (at >= 0 && writtenStart(href.slice(0, at)) === null) fault(ctx, path, `${k.type === "image" ? "a picture" : "a link"} in prose with a value in it is not held ("${href.split(STAND_IN).join("{value}").slice(0, 80)}"): ${NOT_HELD}`);
      }
      walk((k as { tokens?: Token[] }).tokens);
      for (const item of (k as { items?: Token[] }).items ?? []) walk([item]);
      for (const row of [...((k as { header?: { tokens?: Token[] }[] }).header ? [(k as { header: { tokens?: Token[] }[] }).header] : []), ...((k as { rows?: { tokens?: Token[] }[][] }).rows ?? [])]) for (const cell of row) walk(cell.tokens);
    }
  };
  walk(proseMarked.lexer(src));
}

/** An address a widget reads at on the app's own API, held as an api source's path is: from "/", no
 *  other host, no query, plain parts, and each value in it as it is, one part of the path. */
const OWN_PATH = (name: string) => `"${name}" is a path on the app's own host that the page file begins, from "/" ("/api/v1/projects/{$param.id}/notebook"): a page reads no other host`;
function ownPathHeld(t: Text, ctx: Ctx, path: Path, name: string): void {
  const lit = t.parts.map((x) => (typeof x === "string" ? x : "\u0000")).join("");
  if (!lit.startsWith("/") || lit.startsWith("//") || lit.startsWith("/\u0000")) fault(ctx, path, OWN_PATH(name));
  // eslint-disable-next-line no-control-regex -- the control characters are the point
  if (/[?#\\\u0001-\u0020\u007f]/.test(lit) || lit.endsWith("/") || lit.includes("//") || lit.split("/").some((x) => x === "." || x === "..")) fault(ctx, path, `"${name}" is plain parts with "/" between: no "?", no "#", no space, no "/" at its end, and no part that is "." or ".."`);
  t.parts.forEach((x, i) => {
    if (typeof x === "string") return;
    if (x.formats.length) fault(ctx, path, `a value in "${name}" is written as it is: no formatter`);
    if (i + 1 < t.parts.length && typeof t.parts[i + 1] !== "string") fault(ctx, path, `two values in "${name}" have "/" between them`);
  });
}

function value(raw: Raw, spec: PropSpec, ctx: Ctx, path: Path, name: string): Value {
  const t = spec.type;
  const wrong = (): never => fault(ctx, path, `"${name}" is ${typeWords(t)}, not ${typeof raw === "string" ? JSON.stringify(raw) : kindOf(raw)}`);
  const bound = () => { if (!spec.bind) fault(ctx, path, `"${name}" takes only what is written in the page file, not a binding or a {value}`); };
  const fits = (k: Known) => {
    const want: Known = typeof t !== "string" ? ("list" in t ? "list" : "oneOf" in t ? "text" : "any") : t === "number" ? "number" : t === "flag" ? "flag" : t === "pair" || t === "number-pair" ? "list" : t === "value" || t === "said" || t === "moment" || t === "data" ? "any" : "text";
    if (k === "any" || want === "any" || k === want || (want === "text" && k === "number")) return;
    fault(ctx, path, `"${name}" is ${typeWords(t)}, and this gives ${k === "text" ? "words" : k === "list" ? "a list" : k === "flag" ? "true or false" : "a number"}`);
  };
  if (typeof raw === "string") {
    if (raw.startsWith("$$")) raw = raw.slice(1);
    else if (isBinding(raw)) { if (t === "own-path") fault(ctx, path, OWN_PATH(name)); bound(); const e = expr(raw, ctx, path); fits(known(e, ctx, path)); return { kind: "expr", expr: e }; }
    if ((raw as string).includes("{") || (raw as string).includes("}")) {
      const text = words(raw, ctx, path, t === "node");
      const sole = text.parts.length === 1 && typeof text.parts[0] !== "string" ? text.parts[0] : null;
      if (text.parts.some((p) => typeof p !== "string")) {
        bound();
        if (sole && t === "own-path") fault(ctx, path, OWN_PATH(name));
        if (sole && !sole.formats.length) { fits(known(sole.expr, ctx, path)); return { kind: "expr", expr: sole.expr }; }
        if (t === "address") heldStart(text, ctx, path, `"${name}"`);
        if (t === "own-path") { ownPathHeld(text, ctx, path, name); return text; }
        if (t === "number" || t === "flag" || t === "pair" || t === "number-pair" || t === "data" || (typeof t !== "string" && !("oneOf" in t))) fault(ctx, path, `"${name}" is ${typeWords(t)}, and text with a formatter in it gives words`);
        if (typeof t !== "string" && "oneOf" in t) {
          const last = sole?.formats.at(-1);
          // the band formatter gives one of five words: it reaches a prop that takes all five, the badge's band
          if (sole && last?.name === "band") {
            const gives = ["low", "medium", "high", "critical", "unscored"].filter((x) => !t.oneOf.includes(x));
            if (gives.length) fault(ctx, path, `"${name}" is ${typeWords(t)}, and "band" gives ${allowed(gives)} as well`);
            return text;
          }
          if (!sole || last?.name !== "map") fault(ctx, path, `"${name}" is ${typeWords(t)}: a value reaches it whole ($item.tone) or through a map ({$item.status|map:live=${t.oneOf[0]},*=${t.fallback ?? t.oneOf[0]}})`);
          for (const v of [...Object.values(last!.table!), ...(last!.else !== undefined ? [last!.else] : [])]) if (!t.oneOf.includes(v)) fault(ctx, path, `"${name}" is ${typeWords(t)}, and the map gives "${v}"`);
        }
        return text;
      }
      raw = text.parts.join("");   // only {{ and }} in it: plain words
    }
    const s = raw as string;
    if (t === "text" || t === "node" || t === "name" || t === "value" || t === "said" || t === "moment") return { kind: "literal", value: s };
    if (t === "own-path") { ownPathHeld({ kind: "text", parts: [s] }, ctx, path, name); return { kind: "literal", value: s }; }
    if (t === "address") { if (!SAFE_ADDRESS.test(s)) fault(ctx, path, `"${name}" is an address a reader may be sent to: one in this site ("/x", "#x"), or an http, https or mailto one; not ${JSON.stringify(s)}`); return { kind: "literal", value: s }; }
    if (typeof t !== "string" && "oneOf" in t) { if (!t.oneOf.includes(s)) wrong(); return { kind: "literal", value: s }; }
    return wrong();
  }
  if (typeof raw === "number") { if (t === "number" || t === "value" || t === "said" || t === "moment") return { kind: "literal", value: raw }; if (t === "text" || t === "node" || t === "name") return { kind: "literal", value: String(raw) }; return wrong(); }
  if (typeof raw === "boolean") { if (t === "flag") return { kind: "literal", value: raw }; return wrong(); }
  if (Array.isArray(raw)) {
    if (t === "pair") { if (raw.length !== 2 || !raw.every((x) => typeof x === "string")) wrong(); return { kind: "list", items: raw.map((x) => ({ kind: "literal", value: x as string })) }; }
    // two numbers, each written or a value of the page's (a slot's own lon and lat as a map's centre)
    if (t === "number-pair") { if (raw.length !== 2 || !raw.every((x) => (typeof x === "number" && Number.isFinite(x)) || (typeof x === "string" && isBinding(x) && !!spec.bind))) wrong(); return { kind: "list", items: raw.map((x, i) => value(x, { type: "number", bind: spec.bind }, ctx, [...path, i], `${name}'s number`)) }; }
    if (typeof t === "string" || !("list" in t)) return wrong();
    const inner = t.list;
    return { kind: "list", items: raw.map((x, i) => value(x, { type: inner, bind: spec.bind }, ctx, [...path, i], `${name}'s item`)) };
  }
  if (isObj(raw)) {
    if (typeof t !== "string" && "list" in t && "each" in raw) {
      bound();
      for (const k of Object.keys(raw)) if (!["each", "where", "sort", "limit", "thin", "as", "entries"].includes(k)) fault(ctx, [...path, k], `"${k}" is not part of a list prop's each. It has each, where, sort, limit, thin, as and entries`);
      if (raw.entries !== undefined && typeof raw.entries !== "boolean") fault(ctx, [...path, "entries"], `"entries" is true or false: true reads a map as rows, one an entry, { key, value }`);
      // `as`: each item made a row of the widget's, field by field, so an answer's rows, which have the
      // server's names for things, can feed a widget that has its own ({ id: $item.slot_id, label: $item.name })
      let as: Record<string, Value> | undefined;
      if (raw.as !== undefined) {
        const row = typeof t.list !== "string" && "record" in t.list ? t.list.record : null;
        if (!row) fault(ctx, [...path, "as"], `"as" makes each item a row of fields, and "${name}" is ${typeWords(t)}: its items are not rows`);
        if (!isObj(raw.as)) fault(ctx, [...path, "as"], `"as" is a map of the row's fields, each with its value from the item: { ${Object.keys(row!).slice(0, 2).map((k) => `${k}: $item.${k}`).join(", ")} }`);
        as = {};
        for (const [k, v] of Object.entries(raw.as as Obj)) {
          const f = own(row!, k);
          if (!f) fault(ctx, [...path, "as", k], `"${k}" is not a field of a row of "${name}". A row has ${allowed(Object.keys(row!))}`);
          as[k] = value(v, { ...f!, bind: true }, { ...ctx, item: true }, [...path, "as", k], k);
        }
        for (const [k, f] of Object.entries(row!)) if (f.required && !(k in as)) fault(ctx, [...path, "as"], `a row of "${name}" needs "${k}"`);
      }
      return { kind: "query", ...query(raw, ctx, path), ...(raw.entries === true ? { entries: true } : {}), ...(as ? { as } : {}) };
    }
    if (typeof t !== "string" && "map" in t) {
      // a map keyed by name: each entry held to the map's type
      const fields: Record<string, Value> = {};
      for (const [k, v] of Object.entries(raw)) { if (!/^[\w.-]{1,80}$/.test(k) || inherited(k)) fault(ctx, [...path, k], `a name in "${name}" is letters, digits, . - and _, not "${k}"`); fields[k] = value(v, { type: t.map, bind: spec.bind }, ctx, [...path, k], k); }
      return { kind: "record", fields };
    }
    if (typeof t === "string" || !("record" in t)) return wrong();
    const fields: Record<string, Value> = {};
    for (const [k, v] of Object.entries(raw)) {
      const f = own(t.record, k);
      if (!f) fault(ctx, [...path, k], `"${k}" is not part of "${name}". It has ${allowed(Object.keys(t.record))}`);
      fields[k] = value(v, { ...f!, bind: spec.bind }, ctx, [...path, k], k);
    }
    for (const [k, f] of Object.entries(t.record)) if (f.required && !(k in fields)) fault(ctx, path, `"${name}" needs "${k}"`);
    return { kind: "record", fields };
  }
  return wrong();
}

// ---------------------------------------------------------------------------------------------------------------
// blocks
// ---------------------------------------------------------------------------------------------------------------

function blocks(raw: Raw, path: Path, ctx: Ctx, what: string): Block[] {
  if (!Array.isArray(raw)) fault(ctx, path, `${what} is a list of blocks: ${allowed(BLOCKS)}`);
  return (raw as Raw[]).map((b, i) => block(b, [...path, i], ctx));
}

function block(raw: Raw, path: Path, ctx: Ctx): Block {
  if (!isObj(raw)) fault(ctx, path, `a block is a map that starts with what it is (${allowed(BLOCKS)}), not ${kindOf(raw)}`);
  const o = raw as Obj, line = ctx.at(path);
  const kinds = Object.keys(o).filter((k) => (BLOCKS as readonly string[]).includes(k));
  if (kinds.length !== 1) {
    const first = Object.keys(o)[0];
    fault(ctx, first ? [...path, first] : path, kinds.length ? `a block is one thing, and this one is ${kinds.join(" and ")}` : `"${first ?? ""}" is not a block of the app language v0. A block is one of ${allowed(BLOCKS)}`);
  }
  const kind = kinds[0]!;
  const keys = (allowedKeys: readonly string[], what: string) => { for (const k of Object.keys(o)) if (!allowedKeys.includes(k)) fault(ctx, [...path, k], `"${k}" is not something ${what} has. It has ${allowed(allowedKeys)}`); };
  if (kind === "widget") return widget(o, path, ctx, line);
  if (kind === "prose") { keys(["prose"], "prose"); const text = words(o.prose, ctx, [...path, "prose"], false, true); proseAddresses(text, ctx, [...path, "prose"]); return { kind: "prose", text, line }; }
  if (kind === "when") { keys(["when", "do"], "a when"); return { kind: "when", test: expr(o.when, ctx, [...path, "when"]), blocks: blocks(o.do, [...path, "do"], ctx, `a when's "do"`), line }; }
  if (kind === "each") {
    keys(["each", "where", "sort", "limit", "thin", "key", "do", "empty"], "an each");
    const q = query(o, ctx, path), inner = { ...ctx, item: true };
    if (o.key !== undefined && (typeof o.key !== "string" || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(o.key) || FORBIDDEN.includes(o.key))) fault(ctx, [...path, "key"], `an each's key is the name of the field that tells its items apart ("id")`);
    const e: EachBlock = { kind: "each", ...q, ...(o.key !== undefined ? { key: o.key as string } : {}), blocks: blocks(o.do, [...path, "do"], inner, `an each's "do"`), ...(o.empty !== undefined ? { empty: words(o.empty, ctx, [...path, "empty"]) } : {}), line };
    return e;
  }
  // a layout: its blocks alone, or a map with a title and an id beside them
  keys([kind], `a ${kind}`);
  const body = o[kind], k = kind as LayoutKind;
  if (Array.isArray(body)) return { kind: k, blocks: blocks(body, [...path, kind], ctx, `a ${kind}`), line };
  if (!isObj(body)) fault(ctx, [...path, kind], `a ${kind} is a list of blocks, or a map of title, id and blocks`);
  const b = body as Obj, titled = k === "section" || k === "panel";
  for (const key of Object.keys(b)) if (!(titled ? ["title", "id", "blocks"] : ["id", "blocks"]).includes(key)) fault(ctx, [...path, kind, key], `"${key}" is not something a ${kind} has. It has ${titled ? "title, id and blocks" : "id and blocks"}`);
  if (b.id !== undefined && (typeof b.id !== "string" || !/^[a-z][a-z0-9-]*$/.test(b.id))) fault(ctx, [...path, kind, "id"], `an id is lower-case letters, digits and hyphens`);
  return { kind: k, ...(b.title !== undefined ? { title: words(b.title, ctx, [...path, kind, "title"]) } : {}), ...(b.id !== undefined ? { id: b.id as string } : {}), blocks: blocks(b.blocks, [...path, kind, "blocks"], ctx, `a ${kind}'s "blocks"`), line };
}

function widget(o: Obj, path: Path, ctx: Ctx, line: number): WidgetBlock {
  const name = o.widget;
  const entry: WidgetEntry | undefined = typeof name === "string" ? REGISTRY.get(name) : undefined;
  if (!entry) fault(ctx, [...path, "widget"], `"${String(name)}" is not a widget in the registry. The registry has ${allowed(WIDGETS.map((w) => w.name))}`);
  const w = entry!;
  const inside = w.children?.as === "blocks" ? "children" : w.children?.as === "text" ? "text" : null;
  const props: Record<string, Value> = {};
  // The hosts an address of this widget's that is a value from data may point to. It is the page file's list, not a
  // prop of the widget: the compiler holds each such address to it. A picture is not among them: a Hero's mark from
  // data is this site's or none.
  const OUTSIDE = `"outside" is the list of hosts an address from data may point to in this ${w.name}, each written whole (outside: [earthquake.usgs.gov]), ${OUTSIDE_MOST} at most`;
  let outside: string[] | undefined;
  if (OUTSIDE_WIDGETS.includes(w.name) && o.outside !== undefined) {
    const hosts = o.outside;
    if (!Array.isArray(hosts) || !hosts.length || hosts.length > OUTSIDE_MOST) fault(ctx, [...path, "outside"], OUTSIDE);
    (hosts as Raw[]).forEach((h, i) => { if (typeof h !== "string" || !OUTSIDE_HOST.test(h)) fault(ctx, [...path, "outside", i], `a host is written whole, in plain lower-case letters: "earthquake.usgs.gov". Not ${typeof h === "string" ? JSON.stringify(h) : kindOf(h)}: no "*", no "https://", no port, no path, no dot at its end, no address in numbers and no "xn--" name`); });
    if (new Set(hosts as string[]).size !== (hosts as string[]).length) fault(ctx, [...path, "outside"], `"outside" names each host once`);
    outside = hosts as string[];
  }
  for (const [k, v] of Object.entries(o)) {
    if (k === "widget" || k === "on" || k === inside) continue;
    if (k === "outside" && OUTSIDE_WIDGETS.includes(w.name)) continue;
    const spec = own(w.props, k);
    if (!spec) fault(ctx, [...path, k], `"${k}" is not a prop of ${w.name}. ${w.name} has ${allowed([...Object.keys(w.props), ...(inside ? [inside] : []), ...(Object.keys(w.events).length ? ["on"] : [])])}`);
    props[k] = w.name === "Table" && k === "cols" ? { kind: "cols", cols: cols(v, [...path, k], ctx) }
      : w.name === "Table" && k === "key" ? (Array.isArray(v) ? keyFields(v, [...path, k], ctx) : keyField(v, [...path, k], ctx))
      : w.name === "Table" && k === "id" ? keyField(v, [...path, k], ctx, `a table's id is the name of the field whose value is a row's own address ("id": a link to #split opens at the row whose id is split)`)
      : value(v, spec!, ctx, [...path, k], k);
  }
  for (const [k, spec] of Object.entries(w.props)) if (spec.required && !(k in props)) fault(ctx, path, `${w.name} needs "${k}"`);
  // the hosts a link in Markdown from data may point to, each written whole, as an outside link's are
  if ((w.name === "Markdown" || w.name === "Notebook") && o.outside !== undefined) {
    const hosts = Array.isArray(o.outside) ? o.outside : [o.outside];
    if (!hosts.length || hosts.length > OUTSIDE_MOST) fault(ctx, [...path, "outside"], `"outside" is the list of hosts a link in the Markdown may point to, each written whole, ${OUTSIDE_MOST} at most (outside: [earthquake.usgs.gov])`);
    hosts.forEach((h, i) => { if (typeof h !== "string" || !OUTSIDE_HOST.test(h)) fault(ctx, [...path, "outside", i], `a host is written whole, in plain lower-case letters: "earthquake.usgs.gov". Not ${typeof h === "string" ? JSON.stringify(h) : kindOf(h)}: no "*", no "https://", no port, no path, no dot at its end, no address in numbers and no "xn--" name`); });
    if (new Set(hosts as string[]).size !== hosts.length) fault(ctx, [...path, "outside"], `"outside" names each host once`);
  }
  const on: Record<string, SetAction> = {};
  if (o.on !== undefined) {
    if (!isObj(o.on)) fault(ctx, [...path, "on"], `"on" is a map of the widget's events, each with its set`);
    for (const [ev, act] of Object.entries(o.on as Obj)) {
      const spec = own(w.events, ev);
      if (!spec) fault(ctx, [...path, "on", ev], `"${ev}" is not an event of ${w.name}. ${Object.keys(w.events).length ? `Its events: ${allowed(Object.keys(w.events))}` : `${w.name} has no events`}`);
      on[ev] = setAction(act, [...path, "on", ev], { ...ctx, event: spec!.gives });
    }
  }
  // an event the widget cannot do without (Pills' toggle and clear, a field's change): TypeScript would refuse the
  // generated page, a long way from the line that left it out
  for (const [ev, spec] of Object.entries(w.events)) if (spec.required && !own(on, ev)) fault(ctx, path, `${w.name} needs "on: { ${ev}: { set: ... } }": the state its ${ev} sets`);
  let children: Block[] | undefined;
  if (inside === "children") {
    if (o.children === undefined) { if (w.children!.required) fault(ctx, path, `${w.name} needs "children": the blocks inside it`); }
    else {
      children = blocks(o.children, [...path, "children"], { ...ctx, panels: w.name === "Panels" }, `${w.name}'s "children"`);
      const want = w.children!.only;
      // an each or a when inside it holds only those too: a Stat for each of a slot's facts
      const fits = (c: Block): boolean => (c.kind === "widget" ? want!.includes(c.widget) : (c.kind === "each" || c.kind === "when") && c.blocks.length > 0 && c.blocks.every(fits));
      if (want) children.forEach((c, i) => { if (!fits(c)) fault(ctx, [...path, "children", i], `${w.name} holds only ${allowed(want)}`); });
    }
  } else if (inside === "text") {
    if (o.text === undefined) { if (w.children!.required) fault(ctx, path, `${w.name} needs "text": its words`); }
    else props.text = words(o.text, ctx, [...path, "text"], true);
  }
  if (w.name === "Panel" && !ctx.panels) fault(ctx, path, `a Panel stands only straight inside a Panels, each one written out`);
  if (w.name === "Panels") panelsRules(props, children ?? [], path, ctx);
  if (w.name === "Table") tableRules(props, on, path, ctx);
  if (w.name === "Paging" && props.of && props.of.kind !== "query" && props.of.kind !== "expr") fault(ctx, [...path, "of"], `Paging's "of" is the list it counts: a binding, or { each, where }`);
  if (w.name === "Table" && props.rows && props.rows.kind !== "query" && props.rows.kind !== "expr") fault(ctx, [...path, "rows"], `a table's rows are a list it is given: a binding, or { each, where, sort, limit }`);
  // A drawer a screen reader names (the widget can do without, a page file cannot)
  if (w.name === "Tray" && !props.label) fault(ctx, path, `Tray needs "label": what a screen reader calls the drawer ("The kitchen")`);
  if (w.name === "Paging" && !on.shown) fault(ctx, path, `Paging needs "on: { shown: { set: ... } }": the state that keeps how many are shown`);
  return { kind: "widget", widget: w.name, props, on, ...(children ? { children } : {}), ...(outside ? { outside } : {}), line };
}

function keyField(v: Raw, path: Path, ctx: Ctx, says = `a table's key is the name of the field that tells its rows apart ("id")`): Value {
  if (typeof v !== "string" || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(v) || FORBIDDEN.includes(v)) fault(ctx, path, says);
  return { kind: "literal", value: v as string };
}

/** a Table's key of several fields together: rows no one field tells apart */
function keyFields(v: Raw[], path: Path, ctx: Ctx): Value {
  if (v.length < 2 || new Set(v).size !== v.length) fault(ctx, path, `a table's key of several fields names two or more, each once (key: [card, says]); one alone is written as it is (key: id)`);
  return { kind: "list", items: v.map((f, i) => keyField(f, [...path, i], ctx, `a table's key of several fields is their names (key: [card, says])`)) };
}

const COL_KEYS = ["head", "field", "key", "format", "link", "tag", "else", "words", "num", "wrap", "sort", "lead", "when", "or", "outside", "none", "text", "value", "parts", "between", "press"];

function cols(raw: Raw, path: Path, ctx: Ctx): (TableCol | ColsFrom)[] {
  if (!Array.isArray(raw) || !raw.length) fault(ctx, path, `a table's cols is a list of columns, each a map of ${allowed(COL_KEYS)}`);
  const inner = { ...ctx, item: true }, seen = new Set<string>();
  // a press on the cell: the cell's own words as a button that sets the page's state
  const pressOf = (o: Obj, p: Path): { press?: SetAction } => {
    if (o.press === undefined) return {};
    for (const k of ["link", "outside", "parts", "tag"]) if (k in o) fault(ctx, [...p, "press"], `a cell does one thing: "press" (it sets the page's state) goes with a field, a formatter, "text" or "value", not with "${k}"`);
    return { press: setAction(o.press as Raw, [...p, "press"], inner) };
  };
  return (raw as Raw[]).map((c, i) => {
    const p = [...path, i];
    if (!isObj(c)) fault(ctx, p, `a column is a map of ${allowed(COL_KEYS)}`);
    const o = c as Obj;
    // columns from data: a list of { head, field, format?, num?, sort?, lead?, wrap? }, read when the page is drawn, so
    // one page file shows what each kind of row holds
    if ("from" in o) {
      if (Object.keys(o).length !== 1) fault(ctx, p, `columns from data are written alone: "- from: $data.columns", a list of { head, field, format, num, sort, lead, wrap }`);
      if (typeof o.from !== "string" || !isBinding(o.from)) fault(ctx, [...p, "from"], `"from" is the data that lists the columns ($data.columns), each a map of head, field, format, num, sort, lead and wrap`);
      return { from: expr(o.from, ctx, [...p, "from"]) };
    }
    for (const k of Object.keys(o)) if (!COL_KEYS.includes(k)) fault(ctx, [...p, k], `"${k}" is not something a column has. A cell is a field, a field through a formatter, a link or a tag by a map: ${allowed(COL_KEYS)}`);
    // what the cell says where its value is empty: page words, with every kind of cell
    const none = o.none === undefined ? undefined : typeof o.none === "string" && o.none.trim() ? words(o.none, ctx, [...p, "none"]) : fault(ctx, [...p, "none"], `"none" is the words a cell says where its value is empty ("unknown", "(no path)")`);
    if (none && none.parts.some((x) => typeof x !== "string")) fault(ctx, [...p, "none"], `"none" is words alone, with no value in braces: it is said where the row has nothing to show`);
    // a cell of words with the row's values in them, or a value worked out from the row: no field of its own
    if ("text" in o || "value" in o) {
      const cp = "text" in o ? [...p, "text"] : [...p, "value"];
      if ("field" in o) fault(ctx, cp, `a column shows a field, words with the row's values in them ("text"), or a value worked out ("value"): this one has a field as well`);
      for (const k of ["link", "tag", "outside", "or", "parts", "between"]) if (k in o) fault(ctx, [...p, k], `"${k}" goes with a column's field: a cell of "text" or "value" says what it is made of whole`);
      if ("text" in o && "format" in o) fault(ctx, [...p, "format"], `a cell's "text" puts each value through its own formatter, in its braces ("{$item.share|round:1}%"); "format" goes with a field or a value`);
      if (typeof o.key !== "string" || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(o.key)) fault(ctx, [...p, "key"], `a column of "text" or "value" names itself: its key is letters, digits and _ ("network"), what it sorts by and its place in the address`);
      if (seen.has(o.key as string)) fault(ctx, p, `two columns are "${o.key as string}": give one a key of its own`);
      seen.add(o.key as string);
      for (const k of ["num", "wrap", "sort", "lead"]) if (o[k] !== undefined && typeof o[k] !== "boolean") fault(ctx, [...p, k], `"${k}" is true or false`);
      if (o.text !== undefined && (typeof o.text !== "string" || !o.text.includes("{$item"))) fault(ctx, [...p, "text"], `a cell's "text" is words with the row's values in braces: "{$item.as_org} AS{$item.asn}". Words alone are the same in every row: put them in the head`);
      const text = o.text === undefined ? undefined : words(o.text, inner, [...p, "text"], true);
      if (o.value !== undefined && typeof o.value !== "string") fault(ctx, [...p, "value"], `a cell's "value" is an expression on the row: "$item.hits * 100 / $item.total"`);
      const value = o.value === undefined ? undefined : expr(o.value, inner, [...p, "value"]);
      const f = o.format === undefined ? [] : formats(o.format, inner, [...p, "format"], false);
      const when = o.when === undefined ? undefined : expr(o.when, ctx, [...p, "when"]);
      return { ...(when ? { when } : {}), ...pressOf(o, p), key: o.key as string, head: words(o.head ?? o.key, ctx, [...p, "head"]), field: [], ...(text ? { text } : {}), ...(value ? { value } : {}), ...(none ? { none } : {}),
        cell: f.length ? { kind: "format", formats: f } : { kind: "field" }, num: o.num === true, wrap: o.wrap === true, sort: o.sort === true, lead: o.lead === true } as TableCol;
    }
    if (typeof o.field !== "string" || !/^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)*$/.test(o.field) || o.field.split(".").some((x) => FORBIDDEN.includes(x))) fault(ctx, [...p, "field"], `a column's field is the name of the row's field it shows ("place")`);
    const field = (o.field as string).split(".");
    const key = o.key === undefined ? field.join("_") : o.key;
    if (typeof key !== "string" || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) fault(ctx, [...p, "key"], `a column's key is letters, digits and _`);
    if (seen.has(key as string)) fault(ctx, p, `two columns are "${key as string}": give one a key of its own`);
    seen.add(key as string);
    const kinds = ["link", "tag"].filter((k) => k in o);
    if (kinds.length > 1) fault(ctx, p, `a cell is one of a field, a field through a formatter, a link or a tag by a map; this one is both a link and a tag`);
    for (const k of ["num", "wrap", "sort", "lead"]) if (o[k] !== undefined && typeof o[k] !== "boolean") fault(ctx, [...p, k], `"${k}" is true or false`);
    let cell: TableCol["cell"];
    if ("between" in o && !("parts" in o)) fault(ctx, [...p, "between"], `"between" goes with "parts": what stands between one part and the next`);
    if ("parts" in o) {
      // words and links the row holds
      const PARTS = `"parts: true" says the field is a list of words and links, { text, href }, drawn one after another`;
      if (o.parts !== true) fault(ctx, [...p, "parts"], `${PARTS}; not ${typeof o.parts === "string" ? JSON.stringify(o.parts) : kindOf(o.parts)}`);
      for (const k of ["link", "tag", "else", "words", "format", "sort"]) if (k in o) fault(ctx, [...p, k], `${PARTS}: "${k}" goes with a cell of one value`);
      if (o.between !== undefined && (typeof o.between !== "string" || !o.between || /[{}]/.test(o.between) || /\p{L}/u.test(o.between))) fault(ctx, [...p, "between"], `"between" is the mark between one part and the next, with its spaces (between: " \u00b7 "): no words and no value`);
      let hosts: string[] = [];
      if (o.outside !== undefined) {
        const out = o.outside;
        if (!isObj(out) || Object.keys(out).some((k) => k !== "hosts") || !Array.isArray(out.hosts) || !out.hosts.length || out.hosts.length > OUTSIDE_MOST) fault(ctx, [...p, "outside"], `with "parts", "outside" is the list of hosts a link may point to, ${OUTSIDE_MOST} at most: outside: { hosts: [github.com] }`);
        hosts = (out as { hosts: Raw[] }).hosts.map((h, i) => (typeof h === "string" && OUTSIDE_HOST.test(h) ? h : fault(ctx, [...p, "outside", "hosts", i], `a host is written whole, in plain lower-case letters: "github.com". Not ${typeof h === "string" ? JSON.stringify(h) : kindOf(h)}`)));
        if (new Set(hosts).size !== hosts.length) fault(ctx, [...p, "outside", "hosts"], `"hosts" names each host once`);
      }
      cell = { kind: "parts", hosts, between: (o.between as string | undefined) ?? "" };
    } else if ("tag" in o) {
      if ("outside" in o) fault(ctx, [...p, "outside"], `"outside" goes with a field or a formatter: a tag is no link`);
      if ("format" in o) fault(ctx, [...p, "format"], `a tag's cell shows the field by its map, not through a formatter`);
      if (!isObj(o.tag) || !Object.keys(o.tag).length) fault(ctx, [...p, "tag"], `a tag is a map from the field's values to tones: { reviewed: teal, automatic: ochre }. The tones are ${allowed(TONES)}`);
      const tones: Record<string, string> = {};
      for (const [v, tone] of Object.entries(o.tag as Obj)) { if (typeof tone !== "string" || !TONES.includes(tone)) fault(ctx, [...p, "tag", v], `"${String(tone)}" is not a tone. The tones are ${allowed(TONES)}`); tones[v] = tone as string; }
      const other = o.else === undefined ? "grey" : o.else;
      if (typeof other !== "string" || !TONES.includes(other)) fault(ctx, [...p, "else"], `"else" is the tone of a value the map lacks, one of ${allowed(TONES)}`);
      const said: Record<string, string> = {};
      if (o.words !== undefined) {
        if (!isObj(o.words)) fault(ctx, [...p, "words"], `"words" is a map from the field's values to what the tag says`);
        for (const [v, w] of Object.entries(o.words as Obj)) { if (typeof w !== "string") fault(ctx, [...p, "words", v], `a tag's words are words`); said[v] = w as string; }
      }
      cell = { kind: "tag", tones, else: other as string, words: said };
    } else {
      if ("else" in o || "words" in o) fault(ctx, p, `"else" and "words" belong to a tag's cell`);
      const f = o.format === undefined ? [] : formats(o.format, inner, [...p, "format"], false);
      cell = "link" in o ? { kind: "link", to: words(o.link, inner, [...p, "link"]), formats: f } : f.length ? { kind: "format", formats: f } : { kind: "field" };
      // An outside link from a value of the row. A link's address is written by the page file; this is the one narrow
      // addition, for an address the API gives (an earthquake's page at the USGS). The page file names the hosts, each
      // whole, and the kit holds the value to them when it draws.
      if ("outside" in o) {
        const OUT = `"outside" makes the cell a link to an address the row holds, only where that address is an https one of a host listed here: outside: { hosts: [earthquake.usgs.gov], from: url }`;
        if ("link" in o) fault(ctx, [...p, "outside"], `a cell has one link: "link" (an address the page file writes) or "outside" (an address the row holds, of a listed host), not both`);
        if (!isObj(o.outside)) fault(ctx, [...p, "outside"], `${OUT}, not ${kindOf(o.outside)}`);
        const out = o.outside as Obj;
        for (const k of Object.keys(out)) if (k !== "hosts" && k !== "from") fault(ctx, [...p, "outside", k], `"${k}" is not something an outside link has. It has hosts and from`);
        const hosts = out.hosts;
        if (!Array.isArray(hosts) || !hosts.length) fault(ctx, [...p, "outside", "hosts"], `"hosts" is the list of hosts the link may point to, each written whole (hosts: [earthquake.usgs.gov, echo.epa.gov]). ${OUT}`);
        if ((hosts as Raw[]).length > OUTSIDE_MOST) fault(ctx, [...p, "outside", "hosts"], `"hosts" lists ${OUTSIDE_MOST} hosts at most, and this lists ${(hosts as Raw[]).length}`);
        (hosts as Raw[]).forEach((h, i) => {
          if (typeof h !== "string" || !OUTSIDE_HOST.test(h)) fault(ctx, [...p, "outside", "hosts", i], `a host is written whole, in plain lower-case letters: "earthquake.usgs.gov". Not ${typeof h === "string" ? JSON.stringify(h) : kindOf(h)}: no "*", no "https://", no port, no path, no dot at its end, no address in numbers and no "xn--" name`);
        });
        if (new Set(hosts as string[]).size !== (hosts as string[]).length) fault(ctx, [...p, "outside", "hosts"], `"hosts" names each host once`);
        const from = out.from === undefined ? field : typeof out.from === "string" && /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)*$/.test(out.from) && !out.from.split(".").some((y) => FORBIDDEN.includes(y)) ? out.from.split(".") : fault(ctx, [...p, "outside", "from"], `"from" is the row's field that holds the address ("from: url"); left out, it is the column's own field`);
        cell = { kind: "outside", from: from as string[], hosts: hosts as string[], formats: f };
      }
      if (cell.kind === "link") {
        const first = cell.to.parts[0];
        if (typeof first !== "string" || !SAFE_ADDRESS.test(first) || cell.to.parts.some((x) => typeof x === "string" && !SAFE_ADDRESS.test(`#${x}`))) fault(ctx, [...p, "link"], `a link starts with where it goes, written in the page file: an address in this site ("/events?q={$item.place}"), or an http, https or mailto one`);
        heldStart(cell.to, ctx, [...p, "link"], "a link");
      }
    }
    // the fields shown in its place where the column's own is empty: one name, or a list of them in order
    let or: string[][] | undefined;
    if (o.or !== undefined) {
      const names = Array.isArray(o.or) ? o.or : [o.or];
      if (!names.length || !names.every((x) => typeof x === "string" && /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)*$/.test(x) && !x.split(".").some((y) => FORBIDDEN.includes(y)))) fault(ctx, [...p, "or"], `"or" is the field shown where this column's own is empty ("or: slot_id"), or a list of them in order`);
      if ("tag" in o) fault(ctx, [...p, "or"], `"or" goes with a field, a formatter or a link: a tag shows its field by a map`);
      or = (names as string[]).map((x) => x.split("."));
    }
    // a column that is there while something of the page is so: a parameter, a state, the page's data, never a row
    const when = o.when === undefined ? undefined : expr(o.when, ctx, [...p, "when"]);
    return { ...(when ? { when } : {}), ...pressOf(o, p), ...(or ? { or } : {}), ...(none ? { none } : {}), key: key as string, head: words(o.head ?? key, ctx, [...p, "head"]), field, cell, num: o.num === true, wrap: o.wrap === true, sort: o.sort === true, lead: o.lead === true };
  });
}
/** the columns a page file writes out (those from data are read when the page is drawn) */
const written = (c: { cols: (TableCol | ColsFrom)[] }): TableCol[] => c.cols.filter((x): x is TableCol => !("from" in x));

function tableRules(props: Record<string, Value>, on: Record<string, SetAction>, path: Path, ctx: Ctx) {
  const all = props.cols as { kind: "cols"; cols: (TableCol | ColsFrom)[] }, c = { cols: written(all) };
  // a table over a paged api source: the page and the order are the source's own states, which a press of Previous,
  // Next or a column's head sets, so the table says neither, and no set of its own
  const r = props.rows, src = r?.kind === "expr" && r.expr.op === "path" && r.expr.root === "data" && r.expr.path.length === 1 ? own(ctx.data, r.expr.path[0]!) : undefined;
  const paged = src?.kind === "api" ? src.paged : undefined;
  if (paged) {
    for (const k of ["page", "sort", "per"]) if (k in props) fault(ctx, [...path, k], `this table's rows are a paged source, which keeps "${k}" itself (data: ${(r as { expr: { path: string[] } }).expr.path[0]}: paged): the table does not say it too`);
    for (const k of ["page", "sort"]) if (k in on) fault(ctx, [...path, "on", k], `this table's rows are a paged source: a press sets the source's own state, so the table has no "on: { ${k} }"`);
    if (paged.sortable && "sortable" in props) fault(ctx, [...path, "sortable"], `this table's source says which keys the server sorts by (paged: { sortable }): the table does not say it too`);
    // a cell worked out in the page is the page's: the server cannot order its rows by it
    for (const x of c.cols) if (x.sort && (x.value || x.text)) fault(ctx, path, `the column "${x.key}" is worked out in the page ("${x.value ? "value" : "text"}"), and this table's rows are a paged source, which the server orders: it cannot sort by what the page works out. Leave out its "sort", or have the API give the value`);
    if (!paged.sort && (c.cols.some((x) => x.sort) || "sortable" in props)) fault(ctx, path, `a column that sorts needs the source's "sort": the state that keeps the order (paged: { sort: $state.sort })`);
    const st = paged.sort ? ctx.state[paged.sort] : undefined;
    if (st?.type === "one-of") for (const col of c.cols) if (col.sort) for (const want of [col.key, `-${col.key}`]) if (!st.options!.includes(want)) fault(ctx, path, `the column "${col.key}" has "sort: true", and the sort's state has no option "${want}": its head would do nothing. Its options: ${allowed(st.options!)}`);
    return;
  }
  if ("sortable" in props) fault(ctx, [...path, "sortable"], `"sortable" is the list of keys a server sorts by: it goes with rows that are a paged source (data: { name: { api: ..., paged: { ... } } })`);
  for (const [n, d] of Object.entries(ctx.data)) if (d.kind === "api" && d.paged && r?.kind === "query" && r.of.op === "path" && r.of.root === "data" && r.of.path[0] === n) fault(ctx, [...path, "rows"], `"${n}" is a paged source: the server narrows and orders it, a page at a time. A table takes it whole (rows: $data.${n}); what narrows it goes in the source's "query"`);
  if (("page" in props) !== ("page" in on)) fault(ctx, path, `a table whose page is state needs both "page" (the state it reads) and "on: { page: { set: ... } }" (the state it assigns)`);
  if (("sort" in props) !== ("sort" in on)) fault(ctx, path, `a table whose order is state needs both "sort" (the state it reads) and "on: { sort: { set: ... } }" (the state it assigns)`);
  if (c.cols.some((x) => x.sort) && !("sort" in props)) fault(ctx, path, `a column with "sort: true" needs the table's "sort": the state that keeps the order`);
  // a column's head sorts by setting the table's sort state to the column's key, or "-" and the key: a one-of state
  // that lacks either would take neither, and the head would do nothing (QA-4)
  const sortBy = props.sort?.kind === "expr" && props.sort.expr.op === "path" && props.sort.expr.root === "state" ? own(ctx.state, props.sort.expr.path[0]!) : undefined;
  if (sortBy?.type === "one-of") for (const col of c.cols) if (col.sort) for (const want of [col.key, `-${col.key}`]) if (!sortBy.options!.includes(want)) fault(ctx, path, `the column "${col.key}" has "sort: true", and the sort's state has no option "${want}": its head would do nothing. Its options: ${allowed(sortBy.options!)}`);
  if ("per" in props && !("page" in props)) fault(ctx, path, `"per" is rows a page: it needs the table's "page", the state that keeps the page`);
}

// A Panels keeps its layout under a name the page file writes, and the layout names its panels by their ids: so the
// name is written whole, and each panel is written out (no each, no when) with an id of its own
function panelsRules(props: Record<string, Value>, children: Block[], path: Path, ctx: Ctx) {
  const keep = wholly(props.keep);
  if (typeof keep !== "string" || !KEEP.test(keep)) fault(ctx, [...path, "keep"], `a Panels' "keep" is the name its layout is kept under, written whole: lower-case letters, digits and dashes, a letter first, 30 at most (keep: desk)`);
  const seen = new Set<string>();
  children.forEach((c, i) => {
    if (c.kind !== "widget" || c.widget !== "Panel") fault(ctx, [...path, "children", i], `a Panels holds its Panels written out, one by one: the kept layout names each by its id`);
    const id = wholly((c as WidgetBlock).props.id);
    if (typeof id !== "string" || !/^[a-z][a-z0-9-]{0,39}$/.test(id)) fault(ctx, [...path, "children", i, "id"], `a Panel's "id" is written whole: lower-case letters, digits and dashes, a letter first`);
    if (seen.has(id as string)) fault(ctx, [...path, "children", i, "id"], `two Panels in this Panels have the id ${id}`);
    seen.add(id as string);
  });
}

function setAction(raw: Raw, path: Path, ctx: Ctx): SetAction {
  if (!isObj(raw) || !("set" in raw) || Object.keys(raw).length !== 1) fault(ctx, path, `an event may do one thing: set. Write { set: { a state's name: its new value } }`);
  const s = (raw as Obj).set;
  if (!isObj(s) || !Object.keys(s).length) fault(ctx, [...path, "set"], `a set is a map from a state's name to its new value`);
  const set: Record<string, SetValue> = {};
  for (const [n, v] of Object.entries(s as Obj)) {
    const p = [...path, "set", n], def = own(ctx.state, n);
    if (!def) fault(ctx, p, `"${n}" names no state of this page. Its state: ${allowed(Object.keys(ctx.state))}`);
    const d = def!;
    if (isObj(v) && "toggle" in v) {
      if (Object.keys(v).length !== 1) fault(ctx, p, `a toggle is { toggle: the value }`);
      if (d.type !== "set") fault(ctx, p, `only a set can be toggled; "${n}" is a ${d.type}`);
      const e = expr(v.toggle, ctx, [...p, "toggle"]);
      set[n] = { kind: "toggle", expr: e };
      continue;
    }
    const type: PropType = d.type === "number" ? "number" : d.type === "flag" ? "flag" : d.type === "set" ? { list: "name" } : d.type === "one-of" ? { oneOf: d.options!, fallback: String(d.default) } : "text";
    let got: Value;
    if (typeof v === "string" && v.trim() === "$event") { const e = expr(v, ctx, p); const k = known(e, ctx, p); if ((d.type === "number") !== (k === "number")) fault(ctx, p, `"${n}" is a ${d.type}, and this event carries ${k === "number" ? "a number" : "words"}`); if (d.type === "set" || d.type === "flag") fault(ctx, p, `"${n}" is a ${d.type}: ${d.type === "set" ? "toggle the event's value into it ({ toggle: $event }), or give it a list" : "give it true or false"}`); got = { kind: "expr", expr: e }; }
    else got = value(v, { type, bind: true }, ctx, p, n);
    set[n] = { kind: "value", value: got };
  }
  return { set, line: ctx.at(path) };
}
