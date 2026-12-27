// K275, what needs no browser.
//
//   a. a source's own condition (`when`): it is not asked while that is not so, and nothing that reads it is drawn;
//      a source that waits on another says nothing itself (it said "Reading" for ever when the other had failed);
//   b. a page there and not for a search engine, from its data (`head.index`): a kind held back;
//   c. a column's words falling back to another field (`or`): a slot with no name showed its address;
//   e. columns from data that arrive as a map, and one on a field a written column already shows.
//
// holds a, b and d (a press on a head is a step of Back) in a browser.
import { afterAll, describe as group, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import ts from "typescript";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PageFault } from "../bin/pagelang/fault";
import { writeGen } from "../bin/pagelang/gen";
import { readPage } from "../bin/pagelang/read";
import { defineApp } from "../src/app";
import { ApiLine } from "../src/components/ApiLine";
import type { ApiRead } from "../src/lib/pageapi";
import * as R from "../src/lib/pagerun";
import { describe, sayHead } from "../src/lib/seo";
import type { ApiSource } from "../src/types/page";

const kit = join(import.meta.dir, "..");
const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
const page = (head: string, data: string, layout: string) => `page:\n  path: /dex/:kind\n  title: "The {$param.kind} roster"\n  description: D\n${head}data:\n  kinds: { api: /api/v1/dex/kinds, label: the kinds }\n  kind: { from: $data.kinds, where: $item.kind == $param.kind }\n${data}state:\n  page: { type: number, default: 1 }\n  sort: { type: text, default: "-start_utc" }\n  on: { type: flag }\nlayout:\n${layout}`;
const ROSTER = (when: string) => `  roster:\n    api: "/api/v1/dex/{$param.kind}"\n    label: the roster\n${when}    paged: { per: 50, page: $state.page, sort: $state.sort, order: desc, sortable: $data.kind.sortable }\n    rows: /slots\n`;
const TABLE = (col = "{ head: Slot, field: name }") => `  - widget: Table\n    rows: $data.roster\n    key: slot_id\n    cols:\n      - ${col}\n`;
const reads = (head: string, data: string, layout: string) => readPage(page(head, data, layout), "src/pages/roster.page.yaml", "roster");
const fault = (head: string, data: string, layout: string): string => { try { reads(head, data, layout); } catch (e) { if (e instanceof PageFault) return e.what; throw e; } return "no fault: it read"; };
function app(text: string): string {
  const dir = mkdtempSync(join(tmpdir(), "kit-k275-")); temps.push(dir);
  mkdirSync(join(dir, "src/pages"), { recursive: true });
  writeFileSync(join(dir, "src/pages/roster.page.yaml"), text);
  writeGen(dir);
  return dir;
}
const WHEN = "    when: $data.kind and not $data.kind.held\n";
const PINS = "  pins:\n    api: \"/api/v1/dex/{$param.kind}/pins\"\n    label: where the slots are\n    when: $data.kind.n_located >= 25\n";

group("a: a source's own condition", () => {
  test("what a page file may say of it", () => {
    const d = reads("", ROSTER(WHEN), TABLE()).data.roster as ApiSource;
    expect(d.when).toMatchObject({ op: "and" });
    expect((reads("", ROSTER("    when: $state.on\n"), TABLE()).data.roster as ApiSource).when).toEqual({ op: "path", root: "state", path: ["on"] });
    expect(fault("", ROSTER("    when: $data.roster.total > 0\n"), TABLE())).toContain("a source's \"when\" is read before the source is asked, so it cannot read the source's own answer ($data.roster)");
    expect(fault("", ROSTER("    when: $data.nope\n"), TABLE())).toContain("\"$data.nope\" names no source of this page");
    expect(fault("", ROSTER("    when: $item.x\n"), TABLE())).toContain("\"$item\" is an item of a list");
    // one step: a source may not wait on one that itself waits
    expect(fault("", `${ROSTER(WHEN)}  more: { api: /api/v1/more, when: $data.roster.total }\n`, TABLE())).toContain("\"when\" reads \"roster\", which itself waits on another source: one step is as far as it goes");
  });
  test("what the compiler writes: nothing asked until what it rests on is here, and not at all while its condition is not so", () => {
    const dir = app(page("", ROSTER(WHEN) + PINS, `  - widget: GeoMap\n    label: Map\n    many: { each: $data.pins.pins, as: { id: $item.0, lon: $item.2, lat: $item.1, label: $item.0 } }\n${TABLE()}`));
    const src = readFileSync(join(dir, "src/gen/pages/Roster.tsx"), "utf8");
    expect(src).toContain(`const api_roster = A.useApi(api_kinds.has ? ((R.truthy(DATA.kind) && !R.truthy(R.get(DATA.kind, ["held"]))) ? A.apiAddress(["/api/v1/dex/", [R.text(params["kind"])]], { ...A.pagedQuery("offset", 50, state.page, state.sort, "desc", R.get(DATA.kind, ["sortable"])) }) : false) : undefined, { list: "/slots" });`);
    expect(src).toContain(`const api_pins = A.useApi(api_kinds.has ? (R.ge(R.get(DATA.kind, ["n_located"]), 25) ? A.apiAddress(["/api/v1/dex/", [R.text(params["kind"])], "/pins"]) : false) : undefined, { map: true, lists: ["/pins"] });`);
    // a condition on the page's own state alone waits on nothing
    const own = readFileSync(join(app(page("", ROSTER("    when: $state.on\n"), TABLE())), "src/gen/pages/Roster.tsx"), "utf8");
    expect(own).toContain(`const api_roster = A.useApi(api_kinds.has ? (R.truthy(state.on) ? A.apiAddress(`);
    const nm = join(kit, "node_modules");
    const program = ts.createProgram([join(dir, "src/gen/pages/Roster.tsx")], {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.ReactJSX, strict: true, noEmit: true, skipLibCheck: true,
      noUnusedLocals: true, noUnusedParameters: true, noUncheckedIndexedAccess: true, allowImportingTsExtensions: true, resolveJsonModule: true, lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
      types: [], baseUrl: kit, noUncheckedSideEffectImports: false,
      paths: { "@tinymachines/kit/lib/*": ["src/lib/*.ts"], "@tinymachines/kit/components/*": ["src/components/*.tsx"], "@tinymachines/kit/pages/*": ["src/pages/*.tsx"], "@tinymachines/kit/types/*": ["src/types/*.ts"], "@tinymachines/kit/styles/*": ["src/styles/*"],
        "react": [join(nm, "@types/react/index.d.ts")], "react/jsx-runtime": [join(nm, "@types/react/jsx-runtime.d.ts")], "zustand": [join(nm, "zustand")], "zustand/*": [join(nm, "zustand/*")], "marked": [join(nm, "marked")] },
    });
    expect(ts.getPreEmitDiagnostics(program).filter((d) => d.file && d.file.fileName.startsWith(dir)).map((d) => `${d.file!.getLineAndCharacterOfPosition(d.start ?? 0).line + 1}: ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`)).toEqual([]);
  }, 90_000);
  test("a source that waits, or is off, says nothing: the one it waits on has its own line", () => {
    defineApp({ name: "k275", title: "K275", tagline: "t", site: "https://k275.invalid", logo: "/logo.svg", doors: [], pages: [{ path: "/", title: "Home", description: "Home.", index: true, card: "plain" }, { path: "/dex/:kind", title: "The {kind} roster", description: "D", index: true, card: "plain" }] } as unknown as Parameters<typeof defineApp>[0]);
    const read = (state: ApiRead["state"]): ApiRead => ({ state, data: undefined, has: false, fresh: false, why: state === "failed" ? { code: "status", status: 500 } : null, empty: false, retryIn: 0, again: () => {} });
    const line = (state: ApiRead["state"]) => renderToString(createElement(ApiLine, { read: read(state), what: "the roster" }));
    expect(line("waiting")).toBe("");
    expect(line("off")).toBe("");
    expect(line("reading")).toContain("Reading the roster");
    expect(line("failed")).toContain("Could not read the roster: the server answered 500.");
  });
});

group("b: a page that is there and is not for a search engine, from its data", () => {
  test("head.index, read once the data is here", () => {
    const h = reads("  head:\n    title: \"{$data.kind.display_name}\"\n    index: not $data.kind.held\n", ROSTER(WHEN), TABLE()).page;
    expect(h.said?.index).toMatchObject({ op: "not" });
    expect(() => reads("  head: { index: $state.on }\n", ROSTER(WHEN), TABLE())).not.toThrow();   // alone, with no title
    expect(fault("  head: { index: $data.nope }\n", ROSTER(WHEN), TABLE())).toContain("\"$data.nope\" names no source of this page");
    const src = readFileSync(join(app(page("  head:\n    title: \"{$data.kind.display_name}\"\n    index: not $data.kind.held\n", ROSTER(WHEN), TABLE())), "src/gen/pages/Roster.tsx"), "utf8");
    expect(src).toContain(`R.usePageHead(gone ? "gone" : ready ? { name: R.text(R.get(DATA.kind, ["display_name"])), index: !R.truthy(R.get(DATA.kind, ["held"])) } : null);`);
  });
  test("the head it makes: the page's own name, robots told no, the page still there", () => {
    sayHead("/dex/held", { name: "A held kind", index: false });
    expect(describe("/dex/held")).toMatchObject({ name: "A held kind", title: "A held kind · k275", index: false, status: 200, canonical: "https://k275.invalid/dex/held" });
    sayHead("/dex/held", { name: "A kind", index: true });
    expect(describe("/dex/held").index).toBe(true);
    sayHead("/dex/held", null);
  });
});

group("c: a column's words falling back to another field", () => {
  test("or: one field, or several in order", () => {
    const cols = (c: string) => (reads("", ROSTER(WHEN), TABLE(c)).layout[0] as { props: { cols: { cols: { or?: string[][] }[] } } }).props.cols.cols;
    expect(cols("{ head: Slot, field: name, or: slot_id }")[0]!.or).toEqual([["slot_id"]]);
    expect(cols("{ head: Slot, field: name, or: [place, summary.id] }")[0]!.or).toEqual([["place"], ["summary", "id"]]);
    for (const bad of ["or: []", "or: 7", "or: \"a b\"", "or: [name, 3]", "or: constructor"]) expect(fault("", ROSTER(WHEN), TABLE(`{ head: Slot, field: name, ${bad} }`))).toContain("\"or\" is the field shown where this column's own is empty (\"or: slot_id\"), or a list of them in order");
    expect(fault("", ROSTER(WHEN), TABLE("{ head: S, field: status, tag: { live: teal }, or: name }"))).toContain("\"or\" goes with a field, a formatter or a link: a tag shows its field by a map");
    const src = readFileSync(join(app(page("", ROSTER(WHEN), TABLE("{ head: Slot, field: name, or: [place, slot_id], link: \"/dex/{$param.kind}/{$item.slot_id}\" }"))), "src/gen/pages/Roster.tsx"), "utf8");
    expect(src).toContain(`R.text(R.firstOf(R.get(item, ["name"]), R.get(item, ["place"]), R.get(item, ["slot_id"])))`);
  });
  test("the first that says something", () => {
    expect(R.firstOf("", null, "  ", "110020812520", "later")).toBe("110020812520");
    expect(R.firstOf("Loma Prieta", "id-1")).toBe("Loma Prieta");
    expect(R.firstOf(0, "x")).toBe(0);            // a number is something said
    expect(R.firstOf(null, undefined, "")).toBeNull();
    expect(R.text(R.firstOf(undefined, undefined))).toBe("");
  });
});

group("e: columns from data, a map of them, and one on a field already shown", () => {
  test("columns that arrive as a map: one a name, its field the name unless it says another", () => {
    const cols = R.colsOf({ magnitude: { head: "Magnitude", format: "round:1", num: true }, depth: { head: "Depth, km", field: "depth_km" }, junk: "words", none: null, list: [1] });
    expect(cols.map((c) => [c.key, c.head, !!c.num])).toEqual([["magnitude", "Magnitude", true], ["depth_km", "Depth, km", false]]);
    expect(cols[0]!.cell({ magnitude: 6.25 })).toBe("6.3");
    expect(R.colsOf(JSON.parse(`{"__proto__": {"head": "P"}, "constructor": {"head": "C"}, "ok": {"head": "Ok"}}`)).map((c) => c.key)).toEqual(["ok"]);
    // a list of them reads as before
    expect(R.colsOf([{ head: "A", field: "a" }]).map((c) => c.key)).toEqual(["a"]);
  });
  test("one a key: a data column on a field a written column shows gives way to it, wherever it stands", () => {
    const written = (key: string) => ({ key, head: key, cell: () => "w" });
    const data = R.colsOf([{ head: "Name again", field: "name" }, { head: "Place", field: "place" }]);
    expect(R.oneEach([written("name"), ...data]).map((c) => `${c.key}:${c.head}`)).toEqual(["name:name", "place:Place"]);
    expect(R.oneEach([...data, written("name")]).map((c) => `${c.key}:${c.head}`)).toEqual(["place:Place", "name:name"]);
    expect(R.oneEach([written("a"), written("b")]).length).toBe(2);
    const src = readFileSync(join(app(page("", `${ROSTER(WHEN)}  cols: { api: /api/v1/cols }\n`, `  - widget: Table\n    rows: $data.roster\n    key: slot_id\n    cols:\n      - { head: Slot, field: name }\n      - from: $data.cols\n`)), "src/gen/pages/Roster.tsx"), "utf8");
    expect(src).toContain("cols={R.oneEach([");
    expect(src).toContain("...R.colsOf(DATA.cols, sortable),");
    // a table with no columns from data is written as it was
    expect(readFileSync(join(app(page("", ROSTER(WHEN), TABLE())), "src/gen/pages/Roster.tsx"), "utf8")).toContain("cols={[");
  });
});
