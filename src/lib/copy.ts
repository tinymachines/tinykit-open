// The words, in containers. A container is one JSON file a language, keys as nested objects: { "home": { "title":
// "..." } } is "home.title". A value is a string, or a plural set ({ "one": "{n} page", "other": "{n} pages" }, the
// forms the language's own Intl.PluralRules names: Polish has few and many, Arabic six). {name} in a value is filled
// from vars.
//
// English is the source and the fallback, key by key: a half-translated container ships safely, its missing keys in
// English, so translation can go one container and one app at a time while development carries on in English. The
// kit's own words ("kit.*", src/copy/<lang>.json) are registered here; an app gives its own in defineApp({ copy:
// { en, es } }) or by defineCopy(). The reader's language is a fleet pref (one choice on every app on the kit, kept on
// their account once signed in), "" meaning the browser's own; <html lang> and dir follow it.
//
//   t("home.title")                       the active language's, else English's, else the key itself (said once)
//   t("menu.pages", { n: 3 })            a plural set, filled
//   const tr = useCopy();                 a component re-renders when the language changes
import { useSyncExternalStore } from "react";
import { definePref } from "./prefs";
import { app } from "../app";
import kitEn from "../copy/en.json";
import kitEs from "../copy/es.json";
import kitJa from "../copy/ja.json";

export type Copy = { [k: string]: string | Copy };
type Plural = Partial<Record<Intl.LDMLPluralRule, string>>;
type Value = string | Plural;

interface Container { name: string; dir: "ltr" | "rtl"; words: Map<string, Value> }
const containers = new Map<string, Container>();
// the languages an app offers: its own containers. The kit's words fill in the frame for those, never add a language
// of their own (an app in English alone shows no picker and no Spanish frame round English pages).
const offered = new Set<string>(["en"]);
const PLURAL_KEYS = new Set(["zero", "one", "two", "few", "many", "other"]);
const isPlural = (o: Copy) => Object.keys(o).length > 0 && Object.keys(o).every((k) => PLURAL_KEYS.has(k)) && "other" in o;

/** nested JSON to "a.b.c" keys; a plural set stays one value */
function flatten(c: Copy, into: Map<string, Value>, at = "") {
  for (const [k, v] of Object.entries(c)) {
    const key = at ? `${at}.${k}` : k;
    if (typeof v === "string") into.set(key, v);
    else if (v && typeof v === "object") { if (isPlural(v)) into.set(key, v as Plural); else flatten(v, into, key); }
  }
}

// en-plain is Common English: the same pages in short sentences and everyday words, key by key over English
const NAMES: Record<string, string> = { en: "English", "en-plain": "Common English", es: "Español", fr: "Français", de: "Deutsch", pt: "Português", it: "Italiano", ja: "日本語", zh: "中文", ar: "العربية", he: "עברית" };
const RTL = new Set(["ar", "he", "fa", "ur"]);
const subs = new Set<() => void>();
let version = 0;
const changed = () => { version++; apply(); subs.forEach((f) => f()); };

/** Add words to a language's container (merged over what is there: the kit's first, then the app's). `name` is the
 *  language's own name for itself, as the picker shows it ("Español"). */
export function defineCopy(lang: string, copy: Copy, opts: { name?: string; dir?: "ltr" | "rtl"; kit?: boolean } = {}) {
  const id = lang.toLowerCase();
  if (!opts.kit) offered.add(id);
  const c = containers.get(id) ?? { name: opts.name ?? NAMES[id] ?? id, dir: opts.dir ?? (RTL.has(id.split("-")[0]) ? "rtl" : "ltr"), words: new Map() };
  if (opts.name) c.name = opts.name;
  flatten(copy, c.words);
  containers.set(id, c);
  changed();
}

/** the reader's choice: a language id, or "" for the browser's own (one value on every app on the kit) */
export const LANG = definePref<string>({ key: "lang", scope: "fleet", fallback: "", check: (v) => (typeof v === "string" && /^([a-z]{2,3}(-[a-z0-9]{2,8})*)?$/i.test(v) ? v.toLowerCase() : undefined) });

// the app's own containers (defineApp({ copy })), registered the first time words are asked for: app.ts stays free of
// the DOM and of this module
let fromApp = false;
function appCopy() {
  if (fromApp) return;
  let c: Record<string, Record<string, unknown>> | undefined;
  try { c = app().copy; } catch { return; }   // before defineApp: try again next time
  fromApp = true;
  for (const [l, words] of Object.entries(c ?? {})) defineCopy(l, words as Copy);
}

/** the language in use: the reader's choice where there is a container for it, else the first of the browser's
 *  languages there is one for (an exact match, then its primary language: pt-br falls to pt), else English */
/** The language an address asks for, `?hl=es` (the sharing engine's E3): the agent page's alternates
 *  point a search engine at each language by it, so a person who follows one reads that language too.
 * it stays for the visit. Until then it was the view's alone, and the next link lost it: a reader sent to
 *  /lessons?hl=ja had Japanese on that page and English on every page after. Now it is kept for this tab (session
 *  storage: links, reloads, back), until the tab is closed, another address asks for another language, or the reader
 *  picks one in the Menu (`pickLang`), which is the one that is kept for good. It is never written to the reader's
 *  own choice, so a link someone sent changes nothing on their account. A language the app has no container for is
 *  passed over, and takes the place of what was kept. */
const VISIT = "kit.lang.visit";
let hlAt = "", visit: string | null = null;
const offers = (l: string) => /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/.test(l) && (offered.has(l) || offered.has(l.split("-")[0]!));
function keepVisit(l: string) { visit = l; try { if (l) sessionStorage.setItem(VISIT, l); else sessionStorage.removeItem(VISIT); } catch { /* no storage: kept while the page is open */ } }
function viewLang(): string {
  if (typeof location !== "object") { visit = null; hlAt = ""; return ""; }   // no page (a render at build time): no visit
  if (visit === null) { try { visit = sessionStorage.getItem(VISIT) ?? ""; } catch { visit = ""; } }
  if (location.search !== hlAt) { hlAt = location.search; const hl = new URLSearchParams(hlAt).get("hl")?.toLowerCase(); if (hl) keepVisit(hl); }   // kept as asked: the frame reads the language before the app's words are in, so what the app offers is judged below, each time
  return offers(visit) ? visit : "";
}

/** The reader picks a language (the Menu's list; "" is the browser's own): kept as their choice, and it ends the one an
 * address asked for, in the address too, so a reload does not bring it back. */
export function pickLang(l: string): void {
  viewLang(); keepVisit("");
  if (typeof location === "object" && typeof history === "object" && location.search) {
    const q = new URLSearchParams(location.search);
    if (q.has("hl")) { q.delete("hl"); const rest = q.toString(); history.replaceState(history.state, "", `${location.pathname}${rest ? `?${rest}` : ""}${location.hash}`); hlAt = location.search; }
  }
  LANG.set(l);
  changed();
}

export function lang(): string {
  appCopy();
  const want = [viewLang(), LANG.get(), ...(typeof navigator === "object" ? [...(navigator.languages ?? [navigator.language])] : [])].filter(Boolean).map((l) => l.toLowerCase());
  const has = (x: string) => containers.has(x) && offered.has(x);
  for (const l of want) { if (has(l)) return l; const p = l.split("-")[0]; if (has(p)) return p; }
  return "en";
}

/** Which of the languages a thing is in to show (a page file's source with `lang:`): the reader's where it is
 *  one of `has`, or its primary language is; else English, and `fell` where the reader reads another. */
export function langOf(has: readonly string[]): { lang: string; fell: boolean } {
  const l = lang(), p = l.split("-")[0]!;
  return has.includes(l) ? { lang: l, fell: false } : has.includes(p) ? { lang: p, fell: false } : { lang: "en", fell: p !== "en" };
}
/** the name of the language in use, in itself ("日本語") */
export const langName = (): string => containers.get(lang())?.name ?? lang();

/** every language there is a container for, English first, with how much of English each has */
export function languages(): { id: string; name: string; dir: "ltr" | "rtl"; keys: number; of: number }[] {
  appCopy();
  const en = containers.get("en"), of = en?.words.size ?? 0;
  return [...containers.entries()].filter(([id]) => offered.has(id)).sort(([a], [b]) => (a === "en" ? -1 : b === "en" ? 1 : a.localeCompare(b)))
    .map(([id, c]) => ({ id, name: c.name, dir: c.dir, keys: en ? [...en.words.keys()].filter((k) => c.words.has(k)).length : c.words.size, of }));
}

/** the keys English has that `id` lacks: what is left to translate */
export function missing(id: string): string[] {
  appCopy();
  const en = containers.get("en"), c = containers.get(id);
  return en ? [...en.words.keys()].filter((k) => !c?.words.has(k)) : [];
}

const warned = new Set<string>();
const fill = (s: string, vars?: Record<string, string | number>) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s);

/** the words for `key` in the language in use, else English's, else the key itself (said once in the console) */
export function t(key: string, vars?: Record<string, string | number>): string {
  // kit check's words step (the sharing engine's E3) sets this before a page loads, to see which keys it shows
  (globalThis as { __kitWordsAsked?: Set<string> }).__kitWordsAsked?.add(key);
  const l = lang();
  const v = containers.get(l)?.words.get(key) ?? containers.get("en")?.words.get(key);
  if (v == null) { if (!warned.has(key)) { warned.add(key); console.warn(`copy: no words for "${key}"`); } return key; }
  if (typeof v === "string") return fill(v, vars);
  const n = Number(vars?.n ?? 0);
  // the plural form is the language's whose words these are
  const from = containers.get(l)?.words.get(key) ? l : "en";
  const form = new Intl.PluralRules(from).select(n);
  return fill(v[form] ?? v.other ?? "", vars);
}

/** t, with a re-render when the language changes */
export function useCopy(): typeof t {
  // the server snapshot: a page rendered at build time has no reader, so the words are the language lang() finds there,
  // English
  const snap = () => `${version}:${LANG.get()}`;
  useSyncExternalStore((f) => { subs.add(f); const off = LANG.subscribe(f); return () => { subs.delete(f); off(); }; }, snap, snap);
  return t;
}

/** <html lang> and dir, as the language in use says */
function apply() {
  if (typeof document !== "object") return;
  const l = lang(), c = containers.get(l);
  if (document.documentElement.lang !== l) document.documentElement.lang = l;
  const dir = c?.dir ?? "ltr";
  if (document.documentElement.dir !== dir) document.documentElement.dir = dir;
}
LANG.subscribe(() => { version++; apply(); subs.forEach((f) => f()); });

defineCopy("en", kitEn as Copy, { name: "English", kit: true });
defineCopy("es", kitEs as Copy, { name: "Español", kit: true });
defineCopy("ja", kitJa as Copy, { name: "日本語", kit: true });

/** A line of the app's config in the reader's language (lib/configWords for the keys): the translation where
 *  the language in use has one for `key`, else the config's own English. */
export function tc(key: string, english: string, vars?: Record<string, string | number>): string {
  const l = lang();
  if (l === "en") return english;
  const v = containers.get(l)?.words.get(key);
  if (typeof v === "string") return fill(v, vars);
  return english;
}

interface DoorLike { id: string; title: string; hint?: string; pages: { href: string; title: string; hint?: string; group?: string }[] }
/** the app's doors with their words in the reader's language, for the Menu */
export function localDoors<D extends DoorLike>(doors: D[]): D[] {
  if (lang() === "en") return doors;
  return doors.map((d) => ({ ...d, title: tc(`app.doors.${d.id}.title`, d.title), hint: d.hint && tc(`app.doors.${d.id}.hint`, d.hint),
    pages: d.pages.map((p) => ({ ...p, title: tc(`app.doors.${d.id}.pages.${p.href}.title`, p.title), hint: p.hint && tc(`app.doors.${d.id}.pages.${p.href}.hint`, p.hint),
      group: p.group && tc(`app.doors.${d.id}.groups.${p.group}`, p.group) })) }));
}

/** f runs whenever the language in use changes (lib/head re-applies the page's head) */
export function onLang(f: () => void): () => void { subs.add(f); const off = LANG.subscribe(f); return () => { subs.delete(f); off(); }; }
