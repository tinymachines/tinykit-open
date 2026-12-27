// `kit glossary` (docs/glossary.md): an app's glossary, one file a person writes (src/glossary.yaml, or
// .yml or .json), read and checked, and written as the JSON a page reads (public/glossary.json, which the build
// serves at /glossary.json). The check is lib/glossary's own (readGlossary): a term with no definition, two terms of
// one spelling and the like stop it, each said with its key. `kit glossary --check` writes nothing and fails when the
// file has a problem or public/glossary.json is not what it would write; `kit check` runs that for an app that has a
// glossary file.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { readGlossary } from "../src/lib/glossary";

/** where an app's glossary is written, the first there is */
export const SOURCES = ["src/glossary.yaml", "src/glossary.yml", "src/glossary.json"];
/** where the page's copy goes */
export const OUT = "public/glossary.json";

/** the app's glossary file (a path under root), or null when it has none */
export const glossaryFile = (root: string): string | null => SOURCES.find((f) => existsSync(join(root, f))) ?? null;

/** A glossary file read and checked: the JSON a page reads (null with a problem), the problems in words, and how
 *  many terms it has. */
export function glossaryJson(root: string, file: string): { json: string | null; problems: string[]; terms: number } {
  let data: unknown;
  try {
    const text = readFileSync(join(root, file), "utf8");
    data = extname(file) === ".json" ? JSON.parse(text) : Bun.YAML.parse(text);
  } catch (e) { return { json: null, problems: [`${file} cannot be read: ${e instanceof Error ? e.message : String(e)}`], terms: 0 }; }
  const { glossary, problems } = readGlossary(data);
  return { json: glossary ? `${JSON.stringify(glossary, null, 1)}\n` : null, problems: problems.map((p) => `${file}: ${p.message}`), terms: glossary?.terms.length ?? 0 };
}

/** Writes public/glossary.json from the app's glossary file. file: the file to read, when it is not one of SOURCES. */
export function writeGlossary(root: string, file = glossaryFile(root)): { file: string | null; out: string; written: boolean; problems: string[]; terms: number } {
  if (!file) return { file: null, out: OUT, written: false, problems: [], terms: 0 };
  const g = glossaryJson(root, file), at = join(root, OUT);
  if (g.json === null) return { file, out: OUT, written: false, problems: g.problems, terms: 0 };
  const had = existsSync(at) ? readFileSync(at, "utf8") : null;
  if (had !== g.json) { mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, g.json); }
  return { file, out: OUT, written: had !== g.json, problems: [], terms: g.terms };
}

/** What is wrong with an app's glossary as it stands: the file's own problems, or a public/glossary.json that is not
 *  what `kit glossary` writes from it. null for an app with no glossary file. */
export function glossaryStale(root: string): { file: string; wrong: string[]; terms: number } | null {
  const file = glossaryFile(root);
  if (!file) return null;
  const g = glossaryJson(root, file), at = join(root, OUT);
  if (g.json === null) return { file, wrong: g.problems, terms: 0 };
  if (!existsSync(at)) return { file, wrong: [`${OUT} is not there: run kit glossary (it is written from ${file})`], terms: g.terms };
  return { file, wrong: readFileSync(at, "utf8") === g.json ? [] : [`${OUT} is not what kit glossary writes from ${file}: run kit glossary`], terms: g.terms };
}
