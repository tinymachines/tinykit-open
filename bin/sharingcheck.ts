// The sharing engine's E3 in kit check and kit live: what kit-cdn will read of the app for its drawn cards and its
// agent pages, held here before it ever does.
//
//   - words: each page is opened at its default state (the data step's pass, bin/pagedata.ts, which records
//     every key the page asks lib/copy for), and the keys it shows are recorded, less the frame's: kit check writes them
//     to out/words.json and kit deploy publishes them as /words.json, the agent page's words. An app declares nothing.
//   - templates: each card template and agent section the config names is served at /sharing/, and every placeholder
//     in it resolves at the page's default state in every language the app has, as kit-cdn fills it
//     a word in the copy that needs no values, the page's and the app's own words, the
//     theme, and data only from a read the page declares or its compute route ("compute" names the page's own; since
//     v0.3.234 also a part repeated once an item, {{#each data:...}}...{{/each}} with {{row#/x}}, and path data,
//     {{path:...}}, and a picture on the app's own host, {{picture:...}}); and a page's `head` (its title and blurb, the agent page's head) the same way.
//     The head may also say what a preview says (said), its canonical address, whether it is listed
//     (index) and the address its card is drawn at (view), and a page's structured data (`ld`, sharing/<name>.json)
//     is filled the same way, where {{json:...}} puts in a value as it is.
//   - compute: each page's compute route answers its default state with JSON; a pattern's ("/capsules/:id") at its
//     `sample` part.

import type { Declared, Opened } from "./pagedata";

export interface SharedPage extends Declared {
  index?: unknown; words?: unknown; compute?: unknown; template?: unknown; agent?: unknown; head?: unknown; ld?: unknown; sample?: unknown;
}
/** what a page's head may say (title and blurb; the rest), as kit-cdn's */
export const HEAD_KEYS = ["title", "blurb", "said", "canonical", "index", "view"];
/** a pattern's path, as the template's and kit-cdn's */
const PATTERN = /^((?:\/[A-Za-z0-9_.-]+)+)\/:([a-z][a-z0-9_]{0,30})$/;
const SEGMENT = /^[A-Za-z0-9][A-Za-z0-9_-]{0,60}$/;

/** a page's compute route as the check asks it: a pattern's at its sample part ("/api/v1/capsules/:id" at "abc") */
export function computeAt(p: SharedPage): string | null {
  if (typeof p.compute !== "string") return null;
  const m = PATTERN.exec(p.path);
  if (!m) return p.compute;
  return typeof p.sample === "string" && SEGMENT.test(p.sample) ? p.compute.replaceAll(`:${m[2]}`, encodeURIComponent(p.sample)) : null;
}
export type Words = Record<string, string | Record<string, string>>;

const PLACE = /\{\{\s*([^{}]{1,300}?)\s*\}\}/g;
const VAR = /\{[a-zA-Z_][a-zA-Z0-9_]*\}/;
const NAME = /^[a-z0-9][a-z0-9-]{0,40}$/;
const EACH = /\{\{\s*#each\s+([^{}]{1,300}?)\s*\}\}([\s\S]*?)\{\{\s*\/each\s*\}\}/g;
/** as kit-cdn's: items an each repeats over, characters of one path: */
export const MAX_ROWS = 2000, MAX_PATH = 300_000;
const PATH_D = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,+\-\s]*$/;
const FORMS = "t:key, page.title|kicker|blurb, app.name|host|mark, theme.ground|sheet|ink|brand, data:/address#/pointer, data:compute#/pointer, path:compute#/pointer, picture:compute#/pointer, {{#each data:...}}...{{/each}} with row#/pointer";

/** the address a data placeholder reads (data:, path: or an each's), "compute" as the page's own route; null if none */
export function dataAddress(spec: string, compute: unknown): string | null {
  const m = spec.match(/^(?:#each\s+)?(?:data|path|picture|json):\s*([^#]*)/);
  if (!m) return null;
  const a = m[1]!.trim();
  if (a === "row") return null;
  return a === "compute" ? (typeof compute === "string" ? compute : null) : a;
}

/** the placeholders in a template, as kit-cdn reads them */
export function placeholders(text: string): string[] {
  return [...text.matchAll(PLACE)].map((m) => m[1]!.trim());
}

/** RFC 6901, as kit-cdn's: undefined when the pointer names nothing */
export function pointer(doc: unknown, ptr: string): unknown {
  if (ptr === "" || ptr === "/") return doc;
  if (!ptr.startsWith("/")) return undefined;
  let d: unknown = doc;
  for (const raw of ptr.slice(1).split("/")) {
    const k = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    if (Array.isArray(d)) { if (!/^\d+$/.test(k) || Number(k) >= d.length) return undefined; d = d[Number(k)]; }
    else if (d && typeof d === "object") { if (!(k in (d as object))) return undefined; d = (d as Record<string, unknown>)[k]; }
    else return undefined;
  }
  return d;
}

/** What is wrong with the declarations themselves. */
export function sharingDeclProblems(pages: SharedPage[], sharing: unknown): string[] {
  const out: string[] = [];
  if (sharing !== undefined) {
    const s = sharing as { method?: unknown; card?: unknown };
    if (!s || typeof s !== "object" || (s.method !== "template" && s.method !== "default")) out.push(`the app's sharing is { method: "template" | "default", card?: name }, not ${JSON.stringify(sharing)}`);
    else if (s.card !== undefined && (typeof s.card !== "string" || !NAME.test(s.card))) out.push(`the app's sharing.card is a name in sharing/ ("card"), not ${JSON.stringify(s.card)}`);
  }
  for (const p of pages) {
    if (p.compute !== undefined && (typeof p.compute !== "string" || !/^\/(?!\/)[^?#\s]*$/.test(p.compute))) out.push(`${p.path}: compute is a route on the app's own host with no query ("/api/v1/calc"), not ${JSON.stringify(p.compute)}`);
    if (p.ld !== undefined && (typeof p.ld !== "string" || !NAME.test(p.ld))) out.push(`${p.path}: ld is a name in sharing/ ("dex", for sharing/dex.json), not ${JSON.stringify(p.ld)}`);
    if (PATTERN.test(p.path) && p.compute !== undefined && computeAt(p) === null) out.push(`${p.path}: a pattern with a compute route names a sample part to check it at (sample: "abc"), letters, digits, _ and -`);
    for (const k of ["template", "agent"] as const) if (p[k] !== undefined && (typeof p[k] !== "string" || !NAME.test(p[k] as string))) out.push(`${p.path}: ${k} is a name in sharing/ ("card"), not ${JSON.stringify(p[k])}`);
    if (p.head !== undefined) {
      const h = p.head as Record<string, unknown> | null;
      if (!h || typeof h !== "object" || Array.isArray(h) || Object.keys(h).some((k) => !HEAD_KEYS.includes(k)) || Object.values(h).some((v) => typeof v !== "string"))
        out.push(`${p.path}: head is { ${HEAD_KEYS.map((k) => `${k}?`).join(", ")} }, each words with the card's placeholders, not ${JSON.stringify(p.head)}`);
    }
  }
  return out;
}

/** The words each page shows, recorded:
 *  the copy keys the page asked lib/copy for when opened at its default state, in the order it first asked for them,
 *  less the frame's (the config's own, app.*, and any key asked on more than half the pages, of three or more). An
 *  app declares nothing, so nothing can drift from what the page shows and nothing here fails: `kit check` writes
 *  them to out/words.json for the commit it checked, and `kit deploy` publishes them as /words.json, which the agent
 *  page reads. A key that follows the data is recorded when the check saw it, as a person would have. */
export function recordWords(opened: Pick<Opened, "path" | "words">[]): Record<string, string[]> {
  const count = new Map<string, number>();
  for (const o of opened) for (const k of new Set(o.words)) count.set(k, (count.get(k) ?? 0) + 1);
  const frame = (k: string) => k.startsWith("app.") || (opened.length >= 3 && (count.get(k) ?? 0) * 2 > opened.length);
  const out: Record<string, string[]> = {};
  for (const o of opened) out[o.path.replace(/\?.*$/, "")] = [...new Set(o.words)].filter((k) => !frame(k));
  return out;
}

/** What the words step says: never a failure. A page's declared `words` is no longer read. */
export function wordsLines(recorded: Record<string, string[]>, pages: SharedPage[]): string[] {
  const lines: string[] = [];
  const declared = pages.filter((p) => p.words !== undefined).map((p) => p.path);
  if (declared.length) lines.push(`note ${declared.length} page${declared.length === 1 ? "" : "s"} still declare words (${declared.slice(0, 3).join(", ")}${declared.length > 3 ? ", ..." : ""}): since v0.3.222 the check records them, and the declaration is not read; take it out`);
  const n = Object.values(recorded).reduce((a, b) => a + b.length, 0);
  const paths = Object.keys(recorded).length;
  lines.push(`OK   ${paths} page${paths === 1 ? "" : "s"}' words recorded as shown at the default state (${n} keys), for the agent page`);
  return lines;
}

/** One template against the app as kit-cdn would fill it: the problems with each placeholder, in each language. */
export function templateProblems(text: string, ctx: { langs: Record<string, Words>; page: SharedPage; got: Map<string, unknown>; ld?: boolean }): string[] {
  const out = new Set<string>();
  const reads = Array.isArray(ctx.page.reads) ? (ctx.page.reads as string[]).filter((r) => !r.startsWith("POST ")) : [];
  /** the value a data:, path: or each placeholder names at the default state, or a problem */
  const value = (spec: string): { v: unknown } | { why: string } => {
    const raw = spec.replace(/^#each\s+/, "").replace(/^(data|path|picture|json):/, "").trim();
    const [named, ptr = ""] = raw.split("#", 2) as [string, string?];
    if (named === "compute" && typeof ctx.page.compute !== "string") return { why: "data:compute on a page that names no compute route" };
    const address = dataAddress(spec, ctx.page.compute)!;
    if (address !== ctx.page.compute && !reads.includes(address)) return { why: `${address} is not a read or the compute route the page declares` };
    const doc = ctx.got.get(address);
    if (doc === undefined) return { why: `${address} did not answer with JSON at the default state` };
    const v = pointer(doc, ptr);
    return v === undefined ? { why: `#${ptr} names nothing in ${address}'s answer at the default state` } : { v };
  };
  const one = (spec: string, row?: { items: unknown[] }) => {
    if (spec === "row" || spec.startsWith("row#")) {
      if (!row) { out.add(`{{${spec}}} is outside an each`); return; }
      for (const it of row.items.slice(0, 1)) {   // the first item stands for the rest (the app's own back end makes them alike)
        const v = spec === "row" ? it : pointer(it, spec.slice(4).trim());
        if (v === undefined) out.add(`{{${spec}}}: names nothing in an item at the default state`);
        else if (v === null || typeof v === "object") out.add(`{{${spec}}}: is not a word or a number`);
      }
    } else if (spec.startsWith("t:")) {
      const key = spec.slice(2).trim();
      for (const [lang, w] of Object.entries(ctx.langs)) {
        if (lang !== "en" && w[key] === undefined) continue;   // read in English, which is held on its own
        const v = w[key];
        // a language lacking a key reads it in English, as the app shows it: so only English's lack is a failure
        if (typeof v !== "string") out.add(`{{${spec}}}: no word "${key}" in the copy, or it is a plural set`);
        else if (VAR.test(v)) out.add(`{{${spec}}}: "${key}" needs values the template cannot give${lang === "en" ? "" : ` (in ${lang})`}`);
      }
    } else if (spec.startsWith("json:") && !ctx.ld) {
      out.add(`{{${spec}}} is only for a page's structured data (ld)`);
    } else if (spec.startsWith("data:") || spec.startsWith("path:") || spec.startsWith("picture:") || spec.startsWith("json:")) {
      const fromRow = /^(path|picture|json):\s*row\s*(#|$)/.test(spec);
      if (fromRow && !row) { out.add(`{{${spec}}} is outside an each`); return; }
      if (fromRow && !row!.items.length) return;   // nothing to hold it to at the default state
      const r: { v: unknown } | { why: string } = fromRow
        ? ((v) => (v === undefined ? { why: "names nothing in an item at the default state" } : { v }))(pointer(row!.items[0], spec.split("#", 2)[1] ?? ""))
        : value(spec);
      if ("why" in r) out.add(`{{${spec}}}: ${r.why}`);
      else if (spec.startsWith("json:")) { /* any JSON value, as it is */ }
      else if (spec.startsWith("picture:")) { if (typeof r.v !== "string" || !/^\/(?!\/)[^\\\s]{0,1999}$/.test(r.v)) out.add(`{{${spec}}}: is not a picture's address on the app's own host ("/...")`); }
      else if (spec.startsWith("path:")) { if (typeof r.v !== "string" || r.v.length > MAX_PATH || !PATH_D.test(r.v)) out.add(`{{${spec}}}: is not path data (path letters, numbers, spaces and commas, at most ${MAX_PATH})`); }
      else if (r.v === null || typeof r.v === "object") out.add(`{{${spec}}}: #${spec.split("#", 2)[1] ?? ""} is not a word or a number`);
    } else if (!/^(page\.(title|kicker|blurb)|app\.(name|host|mark)|theme\.(ground|sheet|ink|brand))$/.test(spec)) {
      out.add(`{{${spec}}} is no placeholder kit-cdn fills (${FORMS})`);
    }
  };
  const blocks = [...text.matchAll(EACH)];
  const rest = text.replace(EACH, "");
  if (/\{\{\s*[#/]each\b/.test(rest) || blocks.some((b) => /\{\{\s*#each\b/.test(b[2]!))) out.add("an each is not closed, or is inside another");
  else {
    for (const spec of placeholders(rest)) one(spec);
    for (const b of blocks) {
      const spec = b[1]!.trim();
      if (!spec.startsWith("data:")) { out.add(`{{#each ${spec}}} repeats over data:<address or compute>#/pointer only`); continue; }
      const r = value(spec);
      if ("why" in r) { out.add(`{{#each ${spec}}}: ${r.why}`); continue; }
      if (!Array.isArray(r.v)) { out.add(`{{#each ${spec}}}: is not a list at the default state`); continue; }
      if (r.v.length > MAX_ROWS) out.add(`{{#each ${spec}}}: has ${r.v.length} items at the default state, over ${MAX_ROWS}`);
      for (const inner of placeholders(b[2]!)) one(inner, { items: r.v });
    }
  }
  const unclosed = (t: string) => t.replace(PLACE, "").includes("{{");
  if (unclosed(rest) || blocks.some((b) => unclosed(b[2]!))) out.add("a placeholder is not closed");
  return [...out];
}

/** The whole step against a served app (the check's build, or the live site for kit live). */
export async function sharingStep(origin: string, pages: SharedPage[], sharing: unknown, opened: Opened[], fetcher: typeof fetch = fetch): Promise<{ ok: boolean; lines: string[]; words: Record<string, string[]> }> {
  const lines: string[] = [];
  const bad = sharingDeclProblems(pages, sharing);
  for (const b of bad) lines.push(`FAIL ${b}`);
  const tpl = (sharing as { method?: string } | undefined)?.method === "template";
  const words = recordWords(opened);
  lines.push(...wordsLines(words, pages));
  let wrong = 0;
  // the copy as it went out, every language
  const seo = await fetcher(`${origin}/seo.json`).then((r) => r.json() as Promise<{ copy?: Record<string, string> }>).catch(() => ({} as { copy?: Record<string, string> }));
  const langs: Record<string, Words> = {};
  for (const [lang, at] of Object.entries(seo.copy ?? {})) {
    const got = await fetcher(origin + at).then((r) => (r.ok ? r.json() as Promise<{ words?: Words }> : null)).catch(() => null);
    if (got?.words) langs[lang] = got.words;
  }
  const json = async (address: string) => fetcher(origin + address).then(async (r) => (r.ok ? await r.json() : undefined)).catch(() => undefined);
  let computes = 0, filled = 0;
  for (const p of pages) {
    const got = new Map<string, unknown>();
    const state = typeof p.state === "string" ? p.state : "";
    const route = computeAt(p);
    if (route !== null) {
      computes++;
      const r = await fetcher(origin + route + state).catch(() => null);
      const body = r?.ok ? await r.json().catch(() => undefined) : undefined;
      if (body === undefined) { wrong++; lines.push(`FAIL ${p.path}'s compute route ${route}${state} answers ${r ? r.status : "nothing"}${r?.ok ? ", not JSON" : ""} at its default state`); }
      else got.set(p.compute as string, body);
    }
    const names: [string, string][] = [];
    const tname = typeof p.template === "string" ? p.template : tpl ? ((sharing as { card?: string }).card ?? "card") : null;
    if (tname) names.push([tname, "svg"]);
    if (typeof p.agent === "string") names.push([p.agent, "html"]);
    if (typeof p.ld === "string") names.push([p.ld, "json"]);
    for (const [name, ext] of names) {
      const r = await fetcher(`${origin}/sharing/${name}.${ext}`).catch(() => null);
      const text = r?.ok ? await r.text() : null;
      if (text === null) { wrong++; lines.push(`FAIL ${p.path}: /sharing/${name}.${ext} answers ${r ? r.status : "nothing"}, not the file`); continue; }
      const reads = Array.isArray(p.reads) ? (p.reads as string[]).filter((x) => !x.startsWith("POST ")) : [];
      for (const spec of placeholders(text)) {
        const address = dataAddress(spec, p.compute);
        if (address && !got.has(address) && reads.includes(address)) got.set(address, await json(address));
      }
      const probs = templateProblems(text, { langs: Object.keys(langs).length ? langs : { en: {} }, page: p, got, ld: ext === "json" });
      for (const x of probs) { wrong++; lines.push(`FAIL ${p.path} /sharing/${name}.${ext}: ${x}`); }
      if (!probs.length) filled++;
    }
    // the page's head: its title and blurb filled as the agent page fills them, at the default state, and the rest of
    // what it may say
    const head = p.head && typeof p.head === "object" ? p.head as Record<string, unknown> : {};
    for (const k of HEAD_KEYS) {
      const text = head[k];
      if (typeof text !== "string") continue;
      const probs = templateProblems(text, { langs: { en: langs.en ?? {} }, page: p, got });
      for (const x of probs) { wrong++; lines.push(`FAIL ${p.path} head.${k}: ${x}`); }
      if (!probs.length) filled++;
    }
  }
  if (!wrong && (filled || computes)) lines.push(`OK   ${filled} template${filled === 1 ? "" : "s"} and section${filled === 1 ? "" : "s"} filled at their default state in ${Object.keys(langs).length || 1} language${Object.keys(langs).length === 1 ? "" : "s"}${computes ? `; ${computes} compute route${computes === 1 ? "" : "s"} answering their default state` : ""}`);
  else if (!wrong) lines.push("OK   no card templates, agent sections or compute routes (today's Default card)");
  return { ok: !bad.length && !wrong, lines, words };
}
