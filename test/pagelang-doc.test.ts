// docs/app-language.md, held to the compiler (QA-4: its first example and its cols example were refused by kit gen,
// and nothing said which props a widget needs): every YAML example in it compiles, and its props reference is what
// the registry writes (bin/pagelang/reference.ts).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PageFault } from "../bin/pagelang/fault";
import { readPage } from "../bin/pagelang/read";
import { reference } from "../bin/pagelang/reference";
import { WIDGETS } from "../src/registry/index";

const doc = readFileSync(join(import.meta.dir, "../docs/app-language.md"), "utf8");
const examples = [...doc.matchAll(/^```yaml\n([\s\S]*?)^```$/gm)].map((m) => ({ text: m[1]!, line: doc.slice(0, m.index).split("\n").length + 1 }));

// what an example that is a part of a page file stands in: a page with the sources and the state the doc's examples name
const HEAD = "page:\n  path: /doc\n  title: An example\n  description: From the doc.\n";
const DATA = "data:\n  events: { static: events, export: EVENTS }\n";
const STATE = "state:\n  q: { type: text }\n  page: { type: number, default: 1 }\n  show: { type: one-of, options: [all, reviewed] }\n  kind: { type: set }\n  shown: { type: number, in: local, default: 6 }\n";
const whole = (t: string) => (t.startsWith("page:") ? t : t.startsWith("data:") ? `${HEAD}${t}${STATE}layout: []\n` : t.startsWith("state:") ? `${HEAD}${DATA}${t}layout: []\n` : `${HEAD}${DATA}${STATE}layout:\n${t.replace(/^/gm, "  ")}`);

test("the doc has its examples: a whole page file, each primitive, the table's four cells", () => {
  expect(examples.length).toBeGreaterThanOrEqual(9);
  expect(examples.filter((e) => e.text.startsWith("page:")).length).toBeGreaterThanOrEqual(2);
  expect(examples.some((e) => e.text.includes("cols:"))).toBe(true);
});

for (const e of examples) {
  test(`the example at line ${e.line} compiles (${e.text.split("\n")[0]!.slice(0, 40)})`, () => {
    let said = "";
    try { readPage(whole(e.text), "docs/app-language.md", "doc"); } catch (x) { if (!(x instanceof PageFault)) throw x; said = x.what; }
    expect(said).toBe("");
  });
}

test("the props reference in the doc is what the registry writes, widget for widget", () => {
  const a = doc.indexOf("<!-- registry:start -->\n"), b = doc.indexOf("<!-- registry:end -->");
  expect(a).toBeGreaterThan(0);
  expect(doc.slice(a + "<!-- registry:start -->\n".length, b)).toBe(reference());
  for (const w of WIDGETS) expect(reference()).toContain(`### ${w.name}\n`);
  // what QA-4 had to learn from two faults is said: Filter needs a label, Table a key
  expect(reference()).toContain("| `label` | words | yes | yes |");
  expect(reference()).toMatch(/### Table[\s\S]*\| `key` \| the field that tells the rows apart, or several together \(`\[card, says\]`\) \| yes \| no \|/);
  expect(reference()).toMatch(/### Filter[\s\S]*Events, under `on:`: `change` \(`\$event` is words, needed\)\./);
});

test("the doc says what $$ is, how kit gen runs while you work, and that a page with a parameter says its own title", () => {
  for (const said of ["`$$` at the start of words is a dollar sign of their own", "## Running kit gen", "run `kit gen` after you save a page file", "a page with a parameter says its own title", "defineApp(withPageHeads(APP));"]) expect(doc).toContain(said);
});
