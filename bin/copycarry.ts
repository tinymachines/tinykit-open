// kit copy --carry: an app's translations carried over to its page files' words. A page that was written by hand kept
// its words in src/copy under the app's own keys ("parts.behind"); the same words in a page file have the kit's
// (`pg.<page>.<hash>`, `app.pages.<path>.title`), so Spanish and Japanese had to be typed again, page by page. This
// finds, for each page-file word a language lacks, an app key whose English is the same, and takes its translation. A
// value's place may have another name: "Seeing {what}" by hand and "Seeing {0}" in a page file are the same words,
// and the translation's {what} is written {0}.
//
// It never writes over a translation that is there, never carries words whose English differs in a letter, and passes
// over a word two app keys translate two ways (it says which). Plural forms are not carried. `kit copy --carry` says
// what it would do; with --write it writes the language files (two-space JSON), and `kit copy` then counts them.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pageWords } from "./pagelang/gen";

export type Flat = Map<string, string>;
/** the words of a copy file by their dotted keys: words only, no plural forms (a value with one, other ...) */
export function flatWords(o: unknown, into: Flat = new Map(), at = ""): Flat {
  if (o && typeof o === "object" && !Array.isArray(o)) for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    const key = at ? `${at}.${k}` : k;
    if (typeof v === "string") into.set(key, v);
    else if (v && typeof v === "object" && !("other" in v)) flatWords(v, into, key);
  }
  return into;
}

/** words with each named place numbered in the order it first comes ("Seeing {what}" is "Seeing {0}"), and the names
 *  in that order; null for words that hold a brace of their own (they are not carried) */
export function numbered(words: string): { said: string; names: string[] } | null {
  if (/\{\{|\}\}/.test(words)) return null;
  const names: string[] = [];
  const said = words.replace(/\{(\w+)\}/g, (_m, n: string) => { let i = names.indexOf(n); if (i < 0) { names.push(n); i = names.length - 1; } return `{${i}}`; });
  return /[{}]/.test(said.replace(/\{\d+\}/g, "")) ? null : { said, names };
}

export interface Carried { lang: string; key: string; from: string; words: string }
export interface Carry { carried: Carried[]; twoWays: { lang: string; key: string; from: string[] }[] }

/** What can be carried: for each page-file word (`pages`, key to English) a language lacks, the translation of an app
 *  key whose English is the same words. `en` is the app's English, `langs` the other languages, each by key. */
export function carry(pages: ReadonlyMap<string, string>, en: ReadonlyMap<string, string>, langs: ReadonlyMap<string, ReadonlyMap<string, string>>): Carry {
  // the app's own English by its words, numbered: the keys that say each
  const byWords = new Map<string, { key: string; names: string[] }[]>();
  for (const [key, words] of en) {
    if (pages.has(key)) continue;
    const n = numbered(words);
    if (!n) continue;
    (byWords.get(n.said) ?? byWords.set(n.said, []).get(n.said)!).push({ key, names: n.names });
  }
  const carried: Carried[] = [], twoWays: Carry["twoWays"] = [];
  for (const [lang, has] of [...langs].sort(([a], [b]) => a.localeCompare(b))) {
    for (const [key, english] of [...pages].sort(([a], [b]) => a.localeCompare(b))) {
      if (has.has(key)) continue;
      const here = byWords.get(english) ?? [];
      const said = new Map<string, string[]>();
      for (const h of here) {
        const t = has.get(h.key);
        if (t === undefined || /\{\{|\}\}/.test(t)) continue;
        let ok = true;
        const words = t.replace(/\{(\w+)\}/g, (m, n: string) => { const i = h.names.indexOf(n); if (i < 0) { ok = false; return m; } return `{${i}}`; });
        if (!ok) continue;
        (said.get(words) ?? said.set(words, []).get(words)!).push(h.key);
      }
      if (said.size === 1) { const [[words, from]] = [...said]; carried.push({ lang, key, from: from![0]!, words: words! }); }
      else if (said.size > 1) twoWays.push({ lang, key, from: [...said.values()].map((x) => x[0]!) });
    }
  }
  return { carried, twoWays };
}

/** a copy file with words put under their dotted keys; null where a key cannot be put there (a part of it is words) */
export function withWords(o: Record<string, unknown>, add: readonly { key: string; words: string }[]): Record<string, unknown> | null {
  const out = structuredClone(o);
  for (const { key, words } of add) {
    const parts = key.split(".");
    let at: Record<string, unknown> = out;
    for (const p of parts.slice(0, -1)) {
      const next = at[p];
      if (next === undefined) at[p] = {};
      else if (!next || typeof next !== "object" || Array.isArray(next)) return null;
      at = at[p] as Record<string, unknown>;
    }
    at[parts.at(-1)!] = words;
  }
  for (const { key, words } of add) if (flatWords(out).get(key) !== words) return null;
  return out;
}

/** The command: what it carried, or would, for the app in `root`. */
export function carryMain(root: string, write: boolean): { ok: boolean; lines: string[] } {
  const dir = join(root, "src/copy");
  if (!existsSync(join(dir, "en.json"))) return { ok: false, lines: ["FAIL kit copy --carry: no src/copy/en.json here"] };
  const pages = pageWords(root);
  if (!pages.size) return { ok: true, lines: ["kit copy --carry: no page-file words (src/gen/words.json): run kit gen first"] };
  const read = (f: string) => JSON.parse(readFileSync(join(dir, f), "utf8")) as Record<string, unknown>;
  const files = readdirSync(dir).filter((f) => /^[a-z]{2,3}(-[a-z0-9]+)*\.json$/i.test(f) && f !== "en.json");
  const raw = new Map(files.map((f) => [f.replace(/\.json$/, ""), read(f)]));
  const got = carry(pages, flatWords(read("en.json")), new Map([...raw].map(([l, o]) => [l, flatWords(o)])));
  const lines: string[] = [];
  for (const c of got.carried) lines.push(`${c.lang} ${c.key} = "${c.words}" (from ${c.from})`);
  for (const t of got.twoWays) lines.push(`note ${t.lang} ${t.key}: ${t.from.join(" and ")} say it two ways, so it is not carried`);
  let ok = true;
  if (write) for (const [lang, o] of raw) {
    const mine = got.carried.filter((c) => c.lang === lang);
    if (!mine.length) continue;
    const next = withWords(o, mine);
    if (!next) { ok = false; lines.push(`FAIL src/copy/${lang}.json: a key could not be put in it (a part of the key holds words)`); continue; }
    writeFileSync(join(dir, `${lang}.json`), JSON.stringify(next, null, 2) + "\n");
  }
  const n = got.carried.length;
  lines.push(`kit copy --carry: ${n} translation${n === 1 ? "" : "s"} ${write ? "carried into" : "to carry into"} the page files' words${n && !write ? " (kit copy --carry --write writes them)" : ""}`);
  return { ok, lines };
}
