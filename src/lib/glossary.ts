// The glossary helper's words (a button that, when on, finds every word or phrase in a page's text that has a
// definition and underlines it, and a press on one shows the definition under it). This file is the part with no page
// in it: the data an app writes, read and checked, and the matcher that finds its terms in a run of text.
// lib/glossarypage.ts is the part that reads a page with it, components/Glossary the parts a reader sees.
// docs/glossary.md has all of it.
//
// One file an app (YAML or JSON; `kit glossary` turns YAML into the JSON a page reads):
//
//   terms:
//     - term: LoRA
//       also: [low-rank adapter, adapters]
//       def: A small pair of matrices trained beside a frozen weight.
//       link: /glossary#lora
//     - term: {en: frozen, es: congelado}       # a word, its other spellings and its definition may each be given
//       def: {en: Not trained., es: No se entrena.}   # by language; a language with none reads the English
//
// Matching, so that a term is found however a page writes it. Every spelling is scrubbed once: accents off, capitals
// down, curly quotes straight, hyphens and dashes as spaces, soft hyphens and zero-width characters out, spaces
// single. A page's text is cut into words (letters and figures; an apostrophe or a full stop inside a word stays in
// it, as in 0.6B) and each word scrubbed the same way. Then:
//   - whole words only: "rank" is not found in "ranking";
//   - the longest phrase wins: with "adapter" and "low-rank adapter" both terms, "a low-rank adapter" is the phrase;
//   - a phrase's words may be parted by spaces or a hyphen, as written or not ("low rank adapter" too), and by
//     nothing else unless the term itself is written with it;
//   - a plural where it is safe: a term's last word of three letters or more is found with s, es, or ies for y
//     ("adapters", "matrices" is not: it is no such plural), and with 's; a term may say plural: false;
//   - a spelling written all in capitals (OTHER, GPU) is found only in capitals (and GPUs), so a coined NAME is not
//     found in the plain word;
//   - a spelling in a script that parts no words (Japanese, Chinese, Thai) is found wherever it is written.
import type { Problem } from "../widgets/model-diagram.js";

/** a value that may be given once, or by language: { en: ..., es: ... } */
export type ByLang<T> = T | { [lang: string]: T };
/** A term as the file has it, checked: its id (written, or made from its name), its name, its other spellings, its
 *  definition, where to read more, and whether a plural of it is looked for. */
export interface Term { id: string; term: ByLang<string>; also: ByLang<string[]>; def: ByLang<string>; link?: string; plural: boolean }
/** The file, checked. format: how a definition is written, plain text (the default) or Markdown. */
export interface Glossary { about?: string; format: "text" | "markdown"; terms: Term[] }
/** a term as a reader sees it, in one language */
export interface Entry { id: string; term: string; def: string; link?: string }
/** a term found in a text: where it starts and ends (the end is after its last character), and whose it is */
export interface Hit { start: number; end: number; id: string }
export interface Matcher {
  /** every term found in the text, in order, none over another */
  find(text: string): Hit[];
  /** a term by its id, in the matcher's language */
  entry(id: string): Entry | undefined;
  /** every term, in the order written */
  entries: Entry[];
  lang: string;
  format: "text" | "markdown";
}

const isMap = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isWords = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const LANG = /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i;

/** A spelling scrubbed, as every word of a page is before it is held to one: see the top of the file. */
export function scrub(s: string): string {
  return s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, "")
    .replace(/[\u2018\u2019\u02bc\u2032]/g, "'").replace(/[\u201c\u201d\u2033]/g, '"')
    .replace(/[\u2010-\u2015\u2212_-]+/g, " ")
    .toLowerCase().replace(/\s+/g, " ").trim();
}
/** a name as an id: its scrubbed words joined by - */
export const idOf = (name: string): string => scrub(name).replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "term";

/** a value given once or by language, for a language: its own, else its base's (es for es-MX), else English, else
 *  the first there is */
export function pick<T>(v: ByLang<T>, lang: string): T {
  if (!isMap(v)) return v as T;
  const m = v as Record<string, T>, l = lang.toLowerCase();
  return m[l] ?? m[l.split("-")[0]!] ?? m.en ?? Object.values(m)[0]!;
}
/** every language a file's terms are written in ("en" when none says) */
export function languagesOf(g: Glossary): string[] {
  const out = new Set<string>(["en"]);
  for (const t of g.terms) for (const v of [t.term, t.also, t.def]) if (isMap(v)) for (const k of Object.keys(v)) out.add(k.toLowerCase());
  return [...out];
}

/** scripts that part no words: a spelling in one is found wherever it is written */
const SPACELESS = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
/** a word of a text: letters, figures and their marks, with an apostrophe or a full stop inside it kept. A letter
 *  of a script that parts no words is no part of one, so a word written in the middle of such a line (LoRA in a
 *  Japanese sentence) is a whole word there. */
const LETTER = `(?:(?!${SPACELESS.source})[\\p{L}\\p{N}\\p{M}])`;
const WORD = new RegExp(`${LETTER}+(?:['\\u2019.]${LETTER}+)*`, "gu");
/** what parts two words of a phrase, with the spaces and hyphens that do not count taken out */
const gapOf = (s: string) => s.replace(/[\s\u00ad\u2010-\u2015\u2212_-]+/g, "");
/** written all in capitals: two letters or more and none of them small */
const inCapitals = (s: string) => { const letters = s.replace(/[^\p{L}]/gu, ""); return letters.length >= 2 && letters === letters.toUpperCase() && letters !== letters.toLowerCase(); };
/** a word as it may be the plural or the possessive of another: the other, shortest change first. Only a word long
 *  enough that what is left has three letters or more: "ids" is not read as the plural of "id". */
function singulars(w: string): string[] {
  const out: string[] = [], base = w.replace(/'s$/, "");
  if (base !== w) out.push(base);
  if (base.length > 4 && base.endsWith("ies")) out.push(`${base.slice(0, -3)}y`);
  if (base.length > 4 && base.endsWith("es")) out.push(base.slice(0, -2));
  if (base.length > 3 && base.endsWith("s") && !base.endsWith("ss")) out.push(base.slice(0, -1));
  return out;
}
interface Word { raw: string; key: string; start: number; end: number }
const wordsOf = (text: string): Word[] => [...text.matchAll(WORD)].map((m) => ({ raw: m[0], key: scrub(m[0]), start: m.index, end: m.index + m[0].length }));
/** one spelling of a term, ready to be held to a text's words */
interface Spelling { id: string; keys: string[]; raws: string[]; gaps: string[]; exact: boolean; plural: boolean; chars: number }
function spellingOf(id: string, written: string, plural: boolean): Spelling | null {
  const ws = wordsOf(written);
  if (!ws.length) return null;
  const last = ws[ws.length - 1]!.key;
  return { id, keys: ws.map((w) => w.key), raws: ws.map((w) => w.raw), gaps: ws.slice(1).map((w, i) => gapOf(written.slice(ws[i]!.end, w.start))), exact: inCapitals(written),
    plural: plural && /^\p{L}+$/u.test(last), chars: written.length };
}
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The file read and checked: the glossary, or null with its problems, each { key, message }, the key a path
 *  (terms[3].def). A term needs a name and a definition; a key this does not know is ignored (an app's file may say
 *  more of a term than a page needs). Two terms may not have a spelling in common, in any one language. */
export function readGlossary(data: unknown): { glossary: Glossary | null; problems: Problem[] } {
  const problems: Problem[] = [], bad = (key: string, message: string) => { problems.push({ key, message: key ? `${key}: ${message}` : message }); };
  const doc = Array.isArray(data) ? { terms: data } : data;
  if (!isMap(doc) || !Array.isArray(doc.terms)) { bad("", "A glossary is written as a list of terms: terms, then each with its term and its def."); return { glossary: null, problems }; }
  const byLang = <T>(v: unknown, at: string, ok: (x: unknown) => x is T, want: string): ByLang<T> | undefined => {
    if (ok(v)) return v;
    if (!isMap(v) || !Object.keys(v).length) { bad(at, `this must be ${want}, or that by language, as in {en: ..., es: ...}.`); return undefined; }
    let good = true;
    for (const [k, x] of Object.entries(v)) {
      if (!LANG.test(k)) { bad(`${at}.${k}`, `"${k}" is not a language's code, as en or es-MX are.`); good = false; } else if (!ok(x)) { bad(`${at}.${k}`, `this must be ${want}.`); good = false; }
    }
    return good ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k.toLowerCase(), x])) as { [lang: string]: T } : undefined;
  };
  const isList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isWords);
  const terms: Term[] = [], ids = new Map<string, number>();
  doc.terms.forEach((raw, i) => {
    const at = `terms[${i}]`;
    if (!isMap(raw)) return bad(at, "a term is written as keys and values: term, then def.");
    if (raw.term === undefined || raw.term === null) return bad(`${at}.term`, "this is missing. It must be the word or phrase.");
    if (raw.def === undefined || raw.def === null) return bad(`${at}.def`, "this is missing. It must be what the term means, in a sentence or two.");
    const term = byLang(raw.term, `${at}.term`, isWords, "the word or phrase"), def = byLang(raw.def, `${at}.def`, isWords, "what the term means, in words");
    const also = raw.also === undefined || raw.also === null ? [] : byLang(raw.also, `${at}.also`, isList, "a list of other spellings");
    if (raw.link !== undefined && raw.link !== null && !isWords(raw.link)) bad(`${at}.link`, "this must be an address.");
    if (raw.plural !== undefined && typeof raw.plural !== "boolean") bad(`${at}.plural`, "this must be true or false.");
    if (raw.id !== undefined && raw.id !== null && !(typeof raw.id === "string" && /^[\w-]+$/.test(raw.id))) { bad(`${at}.id`, "this must be a name of letters, figures, _ and -."); return; }
    if (term === undefined || def === undefined || also === undefined) return;
    const id = typeof raw.id === "string" ? raw.id : idOf(pick(term, "en"));
    if (ids.has(id)) return bad(`${at}.${typeof raw.id === "string" ? "id" : "term"}`, `"${id}" is the id of terms[${ids.get(id)}] too${typeof raw.id === "string" ? "" : " (it is made from the name: give one of them an id)"}.`);
    ids.set(id, i);
    terms.push({ id, term, also, def, ...(isWords(raw.link) ? { link: raw.link.trim() } : {}), plural: raw.plural !== false });
  });
  if (doc.format !== undefined && doc.format !== "text" && doc.format !== "markdown") bad("format", 'this must be "text" or "markdown".');
  const g: Glossary = { ...(isWords(doc.about) ? { about: doc.about } : {}), format: doc.format === "markdown" ? "markdown" : "text", terms };
  // no spelling may be two terms': a page's word must have one meaning to show
  if (!problems.length) for (const lang of languagesOf(g)) {
    const seen = new Map<string, Term>();
    for (const t of terms) for (const s of spellingsOf(t, lang)) {
      const key = scrub(s), other = seen.get(key);
      if (other && other.id !== t.id) { const i = terms.indexOf(t); if (!problems.some((p) => p.key === `terms[${i}]` && p.message.includes(`"${s}"`))) bad(`terms[${i}]`, `"${s}" is a spelling of terms[${terms.indexOf(other)}] ("${pick(other.term, lang)}") too${lang === "en" ? "" : `, in ${lang}`}.`); }
      else seen.set(key, t);
    }
  }
  return { glossary: problems.length ? null : g, problems };
}
/** a term's spellings for a language: its name and other spellings there, and the English ones (a page in another
 *  language still writes a coined name as it was coined) */
function spellingsOf(t: Term, lang: string): string[] {
  const of = (l: string) => [pick(t.term, l), ...pick(t.also, l)];
  return [...new Set([...of(lang), ...of("en")])];
}

/** The matcher for a language: the glossary's spellings made ready once, so a page's text is read in one pass. */
export function compile(g: Glossary, lang = "en"): Matcher {
  const first = new Map<string, Spelling[]>(), spaceless: { id: string; written: string }[] = [];
  for (const t of g.terms) for (const written of spellingsOf(t, lang)) {
    if (SPACELESS.test(written)) { spaceless.push({ id: t.id, written: written.normalize("NFC") }); continue; }
    const s = spellingOf(t.id, written, t.plural);
    if (s) first.set(s.keys[0]!, [...(first.get(s.keys[0]!) ?? []), s]);
  }
  // of two spellings that start with one word, the longer is tried first
  for (const list of first.values()) list.sort((a, b) => b.keys.length - a.keys.length || b.chars - a.chars);
  spaceless.sort((a, b) => b.written.length - a.written.length);
  const anywhere = spaceless.length ? new RegExp(spaceless.map((s) => escaped(s.written)).join("|"), "gu") : null, whose = new Map(spaceless.map((s) => [s.written, s.id]));
  const entries: Entry[] = g.terms.map((t) => ({ id: t.id, term: pick(t.term, lang), def: pick(t.def, lang), ...(t.link ? { link: t.link } : {}) })), byId = new Map(entries.map((e) => [e.id, e]));
  /** whether a text's word is a spelling's word: the same once scrubbed (and in capitals, for one written so), or,
   *  for its last word, a plural or a possessive of it */
  const same = (w: Word, s: Spelling, k: number): boolean => {
    const last = k === s.keys.length - 1, forms = last && s.plural ? [w.key, ...singulars(w.key)] : [w.key, ...(last && w.key.endsWith("'s") ? [w.key.slice(0, -2)] : [])];
    const form = forms.find((f) => f === s.keys[k]);
    if (form === undefined) return false;
    return !s.exact || w.raw.slice(0, s.raws[k]!.length) === s.raws[k] && w.raw.slice(s.raws[k]!.length) === w.raw.slice(s.raws[k]!.length).toLowerCase();
  };
  const find = (text: string): Hit[] => {
    const ws = wordsOf(text), hits: Hit[] = [];
    for (let i = 0; i < ws.length; i++) {
      const w = ws[i]!;
      // a word may begin a phrase as it is written, or be one whole term in its plural
      const tried = [...(first.get(w.key) ?? []), ...singulars(w.key).flatMap((f) => (first.get(f) ?? []).filter((s) => s.keys.length === 1))];
      const hit = tried.find((s) => i + s.keys.length <= ws.length && s.keys.every((_, k) => same(ws[i + k]!, s, k) && (k === 0 || gapOf(text.slice(ws[i + k - 1]!.end, ws[i + k]!.start)) === s.gaps[k - 1])));
      if (!hit) continue;
      const end = ws[i + hit.keys.length - 1]!;
      hits.push({ start: w.start, end: end.end, id: hit.id });
      i += hit.keys.length - 1;
    }
    if (anywhere) {
      anywhere.lastIndex = 0;
      for (const m of text.matchAll(anywhere)) if (!hits.some((h) => m.index < h.end && m.index + m[0].length > h.start)) hits.push({ start: m.index, end: m.index + m[0].length, id: whose.get(m[0])! });
      hits.sort((a, b) => a.start - b.start);
    }
    return hits;
  };
  return { find, entry: (id) => byId.get(id), entries, lang, format: g.format };
}
