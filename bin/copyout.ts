// The app's words, published: after every build the copy files are written out beside /seo.json, so the engine in
// kit-cdn can read a page's text in each language without the bundle. Written by kit after the build, as the sitemap
// and the card are, so no app's vite config changes.
//
//   dist/copy/<lang>.json   { "lang": "es", "words": { "home.title": "...", "menu.pages": { "one": ..., "other": ... } } }
//   dist/seo.json           gains "copy": { "en": "/copy/en.json", "es": "/copy/es.json", ... }
//
// The words are the app's own (src/copy/<lang>.json), flat, a plural set kept whole, in the file's order; English
// also carries the config's own words (page titles and blurbs, lib/configWords), which the other languages translate
// as app.* keys. The kit's words (kit.*) are written only under a page's `words` prefixes.
//
// Also here: the rule an app that keeps every page's words in its copy files holds (app.yaml `copy: strict`), that
// each language holds every English key. A variant of a language (en-plain) is filled key by key over its base and
// is not held to it.

export type Value = string | Record<string, string>;
export type Words = Record<string, Value>;

const PLURAL = new Set(["zero", "one", "two", "few", "many", "other"]);
const isPlural = (o: object) => Object.keys(o).length > 0 && "other" in o && Object.keys(o).every((k) => PLURAL.has(k));

/** nested JSON to "a.b.c" keys, a plural set kept as one value */
export function flatWords(o: unknown, into: Words = {}, at = ""): Words {
  if (o && typeof o === "object") for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    const key = at ? `${at}.${k}` : k;
    if (typeof v === "string") into[key] = v;
    else if (v && typeof v === "object") { if (isPlural(v)) into[key] = v as Record<string, string>; else flatWords(v, into, key); }
  }
  return into;
}

/** What goes out: each language's words, English with the config's own words under it. `files` is each
 * src/copy/<lang>.json, parsed. The words keep the copy file's order, which
 *  is the order the agent page shows a page's words in, and the kit's own words go out too where a page's `words`
 *  names them (`kit` is the kit's src/copy/<lang>.json, parsed; `prefixes` every page's `words`): a page the kit
 *  draws (the zoo, the sensors) keeps its words in the kit's copy. */
export function publishedCopy(files: Record<string, unknown>, config: Map<string, string>, kit: Record<string, unknown> = {}, prefixes: string[] = []): Record<string, { lang: string; words: Words }> {
  const out: Record<string, { lang: string; words: Words }> = {};
  // a prefix ending in a dot names a group, else one key: they are the keys each page showed
  const kitOnes = prefixes.filter((p) => p.startsWith("kit."));
  for (const lang of Object.keys(files).sort()) {
    const words = flatWords(files[lang]);
    if (lang === "en") for (const [k, v] of config) if (!(k in words)) words[k] = v;
    if (kitOnes.length && kit[lang]) for (const [k, v] of Object.entries(flatWords(kit[lang]))) if (!(k in words) && kitOnes.some((p) => (p.endsWith(".") ? k.startsWith(p) : k === p))) words[k] = v;
    out[lang] = { lang, words };
  }
  return out;
}

/** The words each page showed when kit check last passed (out/words.json), to publish as /words.json: only
 *  when that check was of the commit being deployed, so a deploy never publishes another commit's words. Null, with
 *  why, otherwise; the agent page then shows a page's title, blurb and data without its words. */
export function recordedWords(raw: string | null, head: string): { pages: Record<string, string[]> | null; why: string } {
  if (raw === null) return { pages: null, why: "no out/words.json (kit check writes it)" };
  let r: { commit?: unknown; pages?: unknown };
  try { r = JSON.parse(raw) as typeof r; } catch { return { pages: null, why: "out/words.json does not parse" }; }
  if (r.commit !== head) return { pages: null, why: `out/words.json is of ${String(r.commit)}, not ${head}` };
  const pages = r.pages && typeof r.pages === "object" ? r.pages as Record<string, unknown> : {};
  const ok = Object.fromEntries(Object.entries(pages).filter(([p, ks]) => p.startsWith("/") && Array.isArray(ks))
    .map(([p, ks]) => [p, (ks as unknown[]).filter((k): k is string => typeof k === "string" && /^[A-Za-z0-9_./-]+$/.test(k))]));
  return { pages: ok, why: "" };
}

/** The languages (not variants) that lack English keys, with the keys: for `copy: strict`. */
export function missingKeys(published: Record<string, { words: Words }>): { lang: string; missing: string[] }[] {
  const en = published.en?.words ?? {};
  return Object.keys(published).filter((l) => l !== "en" && !l.includes("-"))
    .map((lang) => ({ lang, missing: Object.keys(en).filter((k) => !(k in published[lang]!.words)) }))
    .filter((m) => m.missing.length);
}
