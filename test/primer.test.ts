// docs/app-language-primer.md, the app language's primer for agents, held to the kit the way
// test/pagelang-doc.test.ts holds the reference: its widget table names exactly the registry's widgets, and it and
// the which-one lines are the widget index's (kit pick); its formatters are the compiler's, its limits are the
// reader's, its gap note names components that are really not in the registry, every YAML example in it compiles, and
// a flow diagram in prose is drawn as it says. A change to the language or the registry that leaves the primer behind
// fails here; the fix is in the same commit.
import { afterAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FORMATS, MAX_DEPTH, MAX_EXPR, MAX_FORMATS } from "../bin/pagelang/expr";
import { PageFault } from "../bin/pagelang/fault";
import { writeGen } from "../bin/pagelang/gen";
import { MAX_BYTES, MAX_NEST, readPage } from "../bin/pagelang/read";
import { safeMarked } from "../src/lib/safemd";
import { WIDGETS } from "../src/registry/index";
import { primerTable, primerWhich, primerWith } from "../bin/pick";

const root = join(import.meta.dir, "..");
const doc = readFileSync(join(root, "docs/app-language-primer.md"), "utf8");
const section = (from: string, to: RegExp): string => { const a = doc.indexOf(from); expect(a).toBeGreaterThanOrEqual(0); const rest = doc.slice(a + from.length); const b = rest.search(to); return b < 0 ? rest : rest.slice(0, b); };
const ticked = (s: string): string[] => [...s.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);
const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });

test("the widget table names exactly the registry's widgets", () => {
  const table = section("## The widget registry", /^\*\*|^## /m).split("\n").filter((l) => l.startsWith("|") && !/^\|\s*-/.test(l)).slice(1);
  const named = new Set(table.flatMap((row) => ticked(row.split("|")[2] ?? "")).filter((w) => /^[A-Z]\w*$/.test(w)));
  const registry = new Set(WIDGETS.map((w) => w.name));
  expect({ missing: [...registry].filter((w) => !named.has(w)).sort(), notInRegistry: [...named].filter((w) => !registry.has(w)).sort() }).toEqual({ missing: [], notInRegistry: [] });
  expect(doc).toContain(`(${WIDGETS.length} entries)`);
});

test("the widget table and the which-one lines are the widget index's, written by bun bin/pick.ts --write-primer", () => {
  expect(doc).toContain(primerTable());
  expect(doc).toContain(primerWhich());
  expect(primerWith(doc)).toBe(doc);
});

test("the formatters are the compiler's, and as many may be chained", () => {
  const line = doc.split("\n").find((l) => l.startsWith("- **Formatters:**")) ?? "";
  const named = new Set(ticked(line).map((t) => t.split(/[:[]/)[0]!));
  expect([...named].sort()).toEqual([...FORMATS].sort());
  const words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
  expect(line).toContain(`Chain at most ${words[MAX_FORMATS]}.`);
});

test("the limits are the reader's", () => {
  const line = doc.split("\n").find((l) => l.startsWith("- Limits:")) ?? "";
  expect(line).toContain(`at most ${MAX_BYTES / 1024} kB`);
  expect(line).toContain(`at most ${MAX_NEST} levels`);
  expect(line).toContain(`at most ${MAX_EXPR.toLocaleString("en-US")} characters, ${MAX_DEPTH} levels deep and ${MAX_DEPTH} operations of arithmetic`);
});

test("the gap note names kit components that are not in the registry", () => {
  const gap = section("**Gap:**", /\n\n/);
  const exported = new Set(readdirSync(join(root, "src/components")).filter((f) => f.endsWith(".tsx"))
    .flatMap((f) => [...readFileSync(join(root, "src/components", f), "utf8").matchAll(/^export (?:default )?(?:function|const|class) ([A-Z]\w*)/gm)].map((m) => m[1]!)));
  const placed = new Set(WIDGETS.flatMap((w) => [w.name, w.export]));
  const names = ticked(gap).filter((w) => /^[A-Z]\w*$/.test(w));
  expect(names.length).toBeGreaterThanOrEqual(5);
  expect(names.filter((n) => !exported.has(n))).toEqual([]);   // each is a component the kit has
  expect(names.filter((n) => placed.has(n))).toEqual([]);      // and none of them can a page file place
  for (const f of ticked(gap).filter((t) => t.includes("/"))) expect(readdirSync(join(root, f.startsWith("docs/") ? "docs" : "src/widgets"))).toContain(f.split("/").pop()!);
});

// what an example that is part of a page file stands in: a page whose path has a kind, with a roster a page at a time
const HEAD = (path: string) => `page:\n  path: ${path}\n  title: "An example"\n  description: From the primer.\n`;
const STATE = "state:\n  page: { type: number, default: 1 }\n  sort: { type: text }\n";
const ROSTER = "data:\n  roster:\n    api: \"/api/v1/dex/{$param.kind}\"\n    paged: { per: 25, page: $state.page, sort: $state.sort, as: offset }\n    rows: /slots\n    total: /total\n";
const whole = (t: string): string => t.startsWith("page:") ? t
  : t.startsWith("data:") ? `${HEAD("/dex/:kind")}${t}${STATE}layout: []\n`
  : t.startsWith("layout:") ? `${HEAD("/doc")}${t}`
  : `${HEAD("/dex/:kind")}${ROSTER}${STATE}layout:\n${t}`;
const examples = [...doc.matchAll(/^```yaml\n([\s\S]*?)^```$/gm)].map((m) => ({ text: m[1]!, line: doc.slice(0, m.index).split("\n").length + 1 }));

test("the primer has its examples", () => { expect(examples.length).toBeGreaterThanOrEqual(4); });
for (const e of examples) {
  test(`the example at line ${e.line} compiles (${e.text.split("\n")[0]!.slice(0, 40)})`, () => {
    let said = "";
    try { readPage(whole(e.text), "docs/app-language-primer.md", "primer"); } catch (x) { if (!(x instanceof PageFault)) throw x; said = `${x.line}: ${x.what}`; }
    expect(said).toBe("");
  });
}

test("a flow diagram in prose reaches the kit's Markdown as a flow block, which it draws", () => {
  const ex = examples.find((e) => e.text.includes("```flow"));
  expect(ex).toBeDefined();
  const dir = mkdtempSync(join(tmpdir(), "kit-primer-")); temps.push(dir);
  mkdirSync(join(dir, "src/pages"), { recursive: true });
  writeFileSync(join(dir, "src/pages/doc.page.yaml"), whole(ex!.text));
  writeGen(dir);
  const gen = readFileSync(join(dir, "src/gen/pages/Doc.tsx"), "utf8");
  expect(gen).toMatch(/<Markdown md=\{[^}]*\} safe \/>/);                                  // prose is the kit's Markdown, safe
  const md = ex!.text.split("\n").slice(2).map((l) => l.slice(6)).join("\n");
  expect(String(safeMarked.parse(md))).toContain('<code class="language-flow">');          // safe mode keeps the block
  const drawn = readFileSync(join(root, "src/components/Markdown.tsx"), "utf8");
  expect(drawn).toContain('querySelectorAll<HTMLElement>("pre > code.language-flow")');   // which Markdown draws
  expect(drawn).toContain('querySelectorAll<HTMLElement>("pre > code.language-feynman")');
});
