// What the first pages some apps moved to page files (25 December 2026) could not say. Each group names its kit
// issue.
import { afterAll, describe as group, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PageFault } from "../bin/pagelang/fault";
import { clashes, compile, writeGen } from "../bin/pagelang/gen";
import { readPage } from "../bin/pagelang/read";
import { apiAddress } from "../src/lib/apiaddress";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { placed } from "../vite/doorplace.js";
import { coded, keyOf, keyOfAll, untick } from "../src/lib/pagerun";

const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
/** page files compiled in a folder of their own: what src/gen holds */
function gen(pages: Record<string, string>): (f: string) => string {
  const dir = mkdtempSync(join(tmpdir(), "kit-k337-")); temps.push(dir);
  mkdirSync(join(dir, "src/pages"), { recursive: true });
  for (const [n, y] of Object.entries(pages)) writeFileSync(join(dir, `src/pages/${n}.page.yaml`), y);
  writeGen(dir);
  return (f) => readFileSync(join(dir, "src/gen", f), "utf8");
}
const fault = (yaml: string): string => { try { readPage(yaml, "src/pages/x.page.yaml", "x"); return ""; } catch (e) { if (e instanceof PageFault) return e.message; throw e; } };
const HEAD = "page:\n  path: /x\n  title: Things\n  description: The things.\n";
const API = "data:\n  list: { api: /api/v1/things, label: the things }\n";

group("a bare binding where words go is refused", () => {
  const panel = (title: string, kind = "panel") => `${HEAD}${API}layout:\n  - each: $data.list\n    do:\n      - ${kind}:\n          title: ${title}\n          blocks:\n            - prose: One of them.\n`;
  test("a panel's and a section's title, with the line and how to write it", () => {
    for (const k of ["panel", "section"]) {
      const f = fault(panel("$item.name", k));
      expect(f).toContain("src/pages/x.page.yaml:11");
      expect(f).toContain(`"$item.name" here is words, and would be shown as it is written: a value among words goes in braces ("{$item.name}")`);
    }
    expect(fault(panel(`"{$item.name}"`))).toBe("");
    expect(gen({ x: panel(`"{$item.name}"`) })("pages/X.tsx")).toContain(`R.get(item, ["name"])`);
  });
  test("prose and what an empty list says are words too; a widget's prop still takes the bare binding", () => {
    expect(fault(`${HEAD}${API}layout:\n  - prose: $data.list.0.note\n`)).toContain("goes in braces");
    expect(fault(`${HEAD}${API}layout:\n  - each: $data.list\n    empty: $data.list\n    do:\n      - prose: One.\n`)).toContain("goes in braces");
    expect(fault(`${HEAD}${API}layout:\n  - { widget: Table, rows: $data.list, key: id, caption: $data.list.0.name, cols: [{ head: Name, field: name }] }\n`)).toBe("");
  });
  test("a dollar that is no value of a page's stays words", () => {
    for (const w of ["$HOME", "$5", "costs $item.name", "$PATH.x"]) expect(fault(panel(JSON.stringify(w)))).toBe("");
  });
});

group("a set in an api source's query", () => {
  const page = (query: string, state = "{ type: set, options: [maple, sesame, hazel], param: project }", api = "/api/v1/lab") => `${HEAD}state:\n  project: ${state}\ndata:\n  list: { api: "${api}", ${query}label: the entries }\nlayout:\n  - { widget: Table, rows: $data.list, key: id, cols: [{ head: Name, field: name }] }\n`;
  test("compiles, and the page table declares what it asks at its default", () => {
    const at = gen({ x: page("query: { project: $state.project }, ") });
    expect(at("pages/X.tsx")).toContain(`A.apiAddress(["/api/v1/lab"], { project: state.project })`);
    expect(at("pages.ts")).toContain(`reads: ["/api/v1/lab"]`);
    expect(gen({ x: page("query: { project: $state.project }, ", "{ type: set, options: [maple, sesame], default: [maple, sesame], param: project }") })("pages.ts")).toMatch(/\/api\/v1\/lab\?project=maple(,|%2C)sesame/);
  });
  test("is written with commas, and left out when nothing is picked", () => {
    const ask = (project: string[], q = "") => apiAddress(["/api/v1/lab"], { project, q });
    expect(ask([])).toBe("/api/v1/lab");
    expect(ask(["maple"])).toBe("/api/v1/lab?project=maple");
    expect(new URL(ask(["maple", "a b&c"], "x")!, "https://x.test").searchParams.get("project")).toBe("maple,a b&c");
    expect(ask(["maple", "hazel"])).toBe("/api/v1/lab?project=maple%2Chazel");
  });
  test("is refused in the path, saying where it goes; a flag is refused in both", () => {
    expect(fault(page("", undefined, "/api/v1/lab/{$state.project}"))).toContain(`"project" is a set: a set goes in the source's "query" (query: { project: $state.project })`);
    expect(fault(page("query: { project: $state.project }, ", "{ type: flag, param: project }"))).toContain(`or a set (its picks, with commas), and "project" is a flag`);
  });
});

group("a Table's key of several fields", () => {
  const page = (key: string) => `${HEAD}${API}layout:\n  - { widget: Table, rows: $data.list, key: ${key}, cols: [{ head: Card, field: card }, { head: Says, field: says }] }\n`;
  test("compiles to all of them; one alone is as it was", () => {
    expect(gen({ x: page("[card, says]") })("pages/X.tsx")).toContain(`rowKey={(item, i) => R.keyOfAll(item, ["card","says"], i)}`);
    expect(gen({ x: page("id") })("pages/X.tsx")).toContain(`rowKey={(item, i) => R.keyOf(item, ["id"], i)}`);
  });
  test("tells Maple's findings apart, where the card alone does not, and never runs two fields together", () => {
    const rows = [{ card: "M4", says: "no weights" }, { card: "M4", says: "no card file" }, { card: "F2", says: "no weights" }];
    expect(new Set(rows.map((r, i) => keyOf(r, ["card"], i))).size).toBe(2);
    expect(new Set(rows.map((r, i) => keyOfAll(r, ["card", "says"], i))).size).toBe(3);
    expect(keyOfAll({ a: "a", b: "bc" }, ["a", "b"], 0)).not.toBe(keyOfAll({ a: "ab", b: "c" }, ["a", "b"], 0));
    expect(keyOfAll({ a: "x" }, ["a", "b"], 3)).toBe(keyOfAll({ a: "x" }, ["a", "b"], 9));
    expect(keyOfAll({}, ["a", "b"], 3)).toBe("#3");
  });
  test("a list of one, a field twice and what is no field's name are refused", () => {
    expect(fault(page("[card]"))).toContain("two or more, each once");
    expect(fault(page("[card, card]"))).toContain("two or more, each once");
    expect(fault(page("[card, a.b]"))).toContain("is their names (key: [card, says])");
  });
});

group("a lede's backticks are the code face", () => {
  const page = (lede: string) => `page:\n  path: /x\n  title: Things\n  description: The things.\n  lede: ${JSON.stringify(lede)}\n${API}layout:\n  - each: $data.list\n    do:\n      - prose: One.\n`;
  const html = (w: string) => renderToString(createElement("p", null, coded(w)));
  test("compiles so only where it has a pair of them; any other lede is as it was", () => {
    const src = gen({ x: page("What `maple export` writes for {$data.list.0.name}.") })("pages/X.tsx");
    expect(src).toMatch(/className="lede">\{.*R\.coded\(R\.words\("pg\.x\.[0-9a-f]+", "What `maple export` writes for \{0\}\.", \{ 0: R\.untick\(/);
    for (const l of ["Plain words.", "One ` alone."]) expect(gen({ x: page(l) })("pages/X.tsx")).not.toContain("R.coded");
  });
  test("draws them, in any language's words, and never a tag or a backtick of the data's", () => {
    expect(html("What `maple export` writes in `bundle.json`.")).toBe('<p>What <code class="pg-code">maple export</code> writes in <code class="pg-code">bundle.json</code>.</p>');
    expect(html(`\`${untick("a`b")}\` and ${untick("`c`")}`)).toBe('<p><code class="pg-code">a`b</code> and `c`</p>');
    expect(html("`<b>x</b>`")).toBe('<p><code class="pg-code">&lt;b&gt;x&lt;/b&gt;</code></p>');
    expect(html("one ` alone")).toBe("<p>one ` alone</p>");
  });
});

group("a page file's place in the Menu", () => {
  const page = (path: string, more = "", door = "door: lab") => `page:\n  path: ${path}\n  title: T\n  description: The page.\n${door ? `  ${door}\n` : ""}${more ? `  ${more}\n` : ""}layout:\n  - prose: One.\n`;
  const list = (hrefs: string[]) => hrefs.map((href) => ({ href, title: href }));
  const order = (own: string[], made: string[], places: Parameters<typeof placed>[2]) => placed(list(own), list(made), places).map((p) => p.href);
  test("beside the page it names, those of one place by their paths, the rest last as before", () => {
    // An app's: the check, the bundles and the backups were second to fourth
    expect(order(["/projects", "/tags", "/live"], ["/backups", "/bundles", "/check"], { "/backups": { after: "/bundles" }, "/bundles": { after: "/check" }, "/check": { after: "/projects" } })).toEqual(["/projects", "/check", "/bundles", "/backups", "/tags", "/live"]);
    expect(order(["/a", "/b"], ["/m", "/n", "/z"], { "/m": { before: "/a" }, "/n": { before: "/a" } })).toEqual(["/m", "/n", "/a", "/b", "/z"]);
    expect(order(["/a", "/b"], ["/m", "/n"], { "/m": { after: "/a" }, "/n": { after: "/a" } })).toEqual(["/a", "/m", "/n", "/b"]);
    expect(order(["/a", "/b"], ["/m", "/n"], { "/m": { after: "/n" } })).toEqual(["/a", "/b", "/n", "/m"]);
    expect(order(["/a"], ["/m"], { "/m": { after: "/gone" } })).toEqual(["/a", "/m"]);
  });
  test("the written withPages puts them there, and an app that says no place has the file it had", async () => {
    const at = gen({ x: page("/notebook", "after: /projects"), y: page("/zed") });
    const src = at("doors.ts");
    expect(src).toContain(`"/notebook": { after: "/projects" },`);
    const run = new Bun.Transpiler({ loader: "ts" }).transformSync(src).replace(/import[^;]*;/g, "").replace(/export /g, "");
    const withPages = new Function("placed", `${run}; return withPages;`)(placed) as (d: unknown[]) => { id: string; pages: { href: string }[] }[];
    const doors = withPages([{ id: "lab", title: "Lab", hint: "", pages: list(["/", "/projects", "/runs"]) }, { id: "you", title: "You", hint: "", pages: list(["/you"]) }]);
    expect(doors.map((d) => d.pages.map((p) => p.href))).toEqual([["/", "/projects", "/notebook", "/runs", "/zed"], ["/you"]]);
    const plain = gen({ x: page("/notebook"), y: page("/zed") })("doors.ts");
    expect(plain).toContain("pages: [...d.pages, ...DOOR_PAGES[d.id]!] }");
    for (const w of ["placed", "PLACES", "doorplace"]) expect(plain).not.toContain(w);
  });
  test("what the app's config takes of src/gen loads in Node from node_modules: from the kit, types and plain JavaScript only", () => {
    const at = gen({ x: page("/notebook", "after: /projects"), y: page("/zed", "before: /notebook") });
    const shipped = (JSON.parse(readFileSync(join(import.meta.dir, "../package.json"), "utf8")) as { exports: Record<string, string> }).exports;
    const ran = ["doors.ts", "pages.ts"].flatMap((f) => [...at(f).matchAll(/^import (?!type )[^;]*? from "([^"]+)";/gm)].map((m) => m[1]!));
    expect(ran).toEqual(["@tinymachines/kit/doorplace"]);
    for (const from of ran) {
      const file = shipped[from.replace("@tinymachines/kit", ".")]!;
      expect(file).toEndWith(".js");
      expect(readFileSync(join(import.meta.dir, "..", file), "utf8")).not.toMatch(/^import /m);
    }
  });
  test("no door, both places, itself and what is no address are refused, with the line", () => {
    expect(fault(page("/x", "after: /a", ""))).toContain("this page names no door");
    expect(fault(page("/x", "after: /a\n  before: /b"))).toContain("not both");
    expect(fault(page("/x", "after: /x"))).toContain("the address of another page");
    expect(fault(page("/x", "before: tags"))).toContain('src/pages/x.page.yaml:6');
  });
  test("a page the door does not have, and a ring, are said", () => {
    const { pages } = compile([{ name: "x", file: "src/pages/x.page.yaml", text: page("/x", "after: /map") }]);
    const side = (behind: string[]) => clashes(pages, { doors: ["lab"], behind: { lab: behind } });
    expect(side(["/map", "/x"])).toEqual([]);
    expect(side(["/", "/x"])).toEqual(['src/pages/x.page.yaml stands after /map, and no page behind the door "lab" has that address: it has /']);
    expect(() => compile([["x", "after: /y"], ["y", "before: /x"]].map(([n, m]) => ({ name: n!, file: `src/pages/${n}.page.yaml`, text: page(`/${n}`, m) })))).toThrow("round to the first, so none has a place: /x, /y");
  });
});
