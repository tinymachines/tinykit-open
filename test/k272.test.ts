// K272, what needs no browser.
//
//   1. the sort direction: a paged source says how its order is sent (the API takes sort and a separate desc, and
//      ignored the kit's signed sort=-name), and only an order the server sorts by is sent, so a head's arrow is what
//      the server did;
//   2. columns by kind or from data, so a roster is one page file and not eighty: a column that is there while
//      something of the page is so (`when`), columns read from data (`from`), and a source made from another's data
//      (the kind a roster is of, picked from the list of kinds).
//
// holds both in a browser against a stand-in API that takes sort and desc.
import { afterAll, describe as group, expect, test } from "bun:test";
import ts from "typescript";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PageFault } from "../bin/pagelang/fault";
import { writeGen } from "../bin/pagelang/gen";
import { readPage } from "../bin/pagelang/read";
import { apiAddress, pagedQuery, sortSent } from "../src/lib/apiaddress";
import * as R from "../src/lib/pagerun";
import type { ApiSource } from "../src/types/page";

const kit = join(import.meta.dir, "..");
const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
const HEAD = "page:\n  path: /dex/:kind\n  title: T\n  description: D\n";
const STATE = "state:\n  page: { type: number, default: 1 }\n  sort: { type: text, default: \"-start_utc\" }\n";
const KINDS = "  kinds: { api: /api/v1/dex/kinds }\n  kind: { from: $data.kinds, where: $item.kind == $param.kind }\n  byKind: { static: columns, export: BY_KIND }\n";
const roster = (paged: string, more = "") => `  roster:\n    api: "/api/v1/dex/{$param.kind}"\n    paged: ${paged}\n    rows: /slots\n${more}`;
const TABLE = (cols: string, more = "") => `layout:\n  - widget: Table\n    rows: $data.roster\n    key: slot_id\n${more}    cols:\n${cols}`;
const NAME = "      - { head: Name, field: name }\n";
const reads = (data: string, layout = "layout: []\n") => readPage(`${HEAD}data:\n${data}${STATE}${layout}`, "src/pages/x.page.yaml", "x");
const fault = (data: string, layout?: string): string => { try { reads(data, layout); } catch (e) { if (e instanceof PageFault) return e.what; throw e; } return "no fault: it read"; };
const DESC = "{ per: 50, page: $state.page, sort: $state.sort, order: desc, sortable: $data.kind.sortable }";
const PAGE = `${HEAD}data:\n${KINDS}  columns: { from: $data.byKind, key: $param.kind }\n${roster(DESC)}${STATE}${TABLE(`      - { head: Slot, field: name, link: "/dex/{$param.kind}/{$item.slot_id}", lead: true }\n      - { head: Started, field: start_utc, format: date }\n      - { head: Place, field: place, when: "$param.kind == 'eq'" }\n      - from: $data.columns\n`)}  - prose: "The kind holds {$data.kind.n_slots|number} slots."\n`;
function app(pages: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "kit-k272-")); temps.push(dir);
  mkdirSync(join(dir, "src/pages"), { recursive: true }); mkdirSync(join(dir, "src/data"), { recursive: true });
  writeFileSync(join(dir, "src/data/columns.ts"), "export const BY_KIND = { eq: [{ head: \"Magnitude\", field: \"magnitude\", format: \"round:1\", num: true }] };\n");
  for (const [n, t] of Object.entries(pages)) writeFileSync(join(dir, `src/pages/${n}.page.yaml`), t);
  writeGen(dir);
  return dir;
}
function accepted(dir: string, files: string[]): string[] {
  const nm = join(kit, "node_modules");
  const program = ts.createProgram(files.map((f) => join(dir, f)), {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.ReactJSX, strict: true, noEmit: true, skipLibCheck: true,
    noUnusedLocals: true, noUnusedParameters: true, noUncheckedIndexedAccess: true, allowImportingTsExtensions: true, resolveJsonModule: true, lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
    types: [], baseUrl: kit, noUncheckedSideEffectImports: false,
    paths: { "@tinymachines/kit/lib/*": ["src/lib/*.ts"], "@tinymachines/kit/components/*": ["src/components/*.tsx"], "@tinymachines/kit/types/*": ["src/types/*.ts"], "@tinymachines/kit/styles/*": ["src/styles/*"],
      "react": [join(nm, "@types/react/index.d.ts")], "react/jsx-runtime": [join(nm, "@types/react/jsx-runtime.d.ts")], "zustand": [join(nm, "zustand")], "zustand/*": [join(nm, "zustand/*")], "marked": [join(nm, "marked")] },
  });
  return ts.getPreEmitDiagnostics(program).filter((d) => d.file && d.file.fileName.startsWith(dir)).map((d) => `${d.file!.fileName.slice(dir.length + 1)}:${d.file!.getLineAndCharacterOfPosition(d.start ?? 0).line + 1}: ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`);
}

group("item 1: the sort direction a server takes, and an arrow that says what it did", () => {
  test("how the order is sent: signed, or sort and a separate desc said every time", () => {
    expect(pagedQuery("offset", 50, 1, "-start_utc")).toEqual({ limit: 50, offset: 0, sort: "-start_utc" });
    expect(pagedQuery("offset", 50, 1, "-start_utc", "desc")).toEqual({ limit: 50, offset: 0, sort: "start_utc", desc: "true" });
    // low to high is said too: an app's API takes a bare sort=name as high to low
    expect(pagedQuery("offset", 50, 3, "name", "desc")).toEqual({ limit: 50, offset: 100, sort: "name", desc: "false" });
    expect(pagedQuery("page", 25, 2, "-mag", "desc")).toEqual({ page: 2, per: 25, sort: "mag", desc: "true" });
    // no order kept: nothing of it is sent, and the server's own order stands
    expect(pagedQuery("offset", 50, 1, "", "desc")).toEqual({ limit: 50, offset: 0 });
    expect(apiAddress(["/api/v1/dex/", ["eq"]], pagedQuery("offset", 50, 2, "-start_utc", "desc"))).toBe("/api/v1/dex/eq?limit=50&offset=50&sort=start_utc&desc=true");
  });
  test("only an order the server sorts by is sent, however the address came to say it", () => {
    const keys = ["start_utc", "name", "n_obs"];
    expect(sortSent("-name", keys)).toBe("-name");
    expect(sortSent("name", keys)).toBe("name");
    for (const typed of ["magnitude", "-magnitude", "slot_id", "name;drop", "a b", "", "--name"]) expect(sortSent(typed, keys)).toBe("");
    // a server that names no keys sorts by none; one whose list is not known to the page is not held to one
    expect(sortSent("name", [])).toBe("");
    expect(sortSent("name", null)).toBe("");
    expect(sortSent("name")).toBe("name");
    expect(pagedQuery("offset", 50, 1, "-magnitude", "desc", keys)).toEqual({ limit: 50, offset: 0 });
    expect(pagedQuery("offset", 50, 1, "-name", "desc", keys)).toEqual({ limit: 50, offset: 0, sort: "name", desc: "true" });
    expect(pagedQuery("offset", 50, 1, "-name", "signed", keys)).toEqual({ limit: 50, offset: 0, sort: "-name" });
  });
  test("what a page file may say of the order, and what it may not", () => {
    const d = reads(KINDS + roster(DESC)).data.roster as ApiSource;
    expect(d.paged).toMatchObject({ per: 50, page: "page", sort: "sort", as: "offset", order: "desc", sortable: { op: "path", root: "data", path: ["kind", "sortable"] } });
    expect((reads(roster("{ page: $state.page, sort: $state.sort }")).data.roster as ApiSource).paged!.order).toBeUndefined();   // signed, the kit's own way, unless said
    expect((reads(roster("{ page: $state.page, sort: $state.sort, order: signed }")).data.roster as ApiSource).paged!.order).toBeUndefined();
    expect(fault(roster("{ page: $state.page, sort: $state.sort, order: down }"))).toContain("\"order\" is how the order is sent: signed (sort=-mag for mag, high to low) or desc (sort=mag and desc=true), not \"down\"");
    expect(fault(roster("{ page: $state.page, order: desc }"))).toContain("\"order\" goes with \"sort\", the state that keeps the order");
    expect(fault(KINDS + roster("{ page: $state.page, sortable: $data.kind.sortable }"))).toContain("\"sortable\" goes with \"sort\"");
    // desc is the source's to write when the order is sent that way
    expect(fault(roster("{ page: $state.page, sort: $state.sort, order: desc }", "    query: { desc: true }\n"))).toContain("a paged source writes \"desc\" itself (limit, offset, sort, desc)");
    expect(() => reads(roster("{ page: $state.page, sort: $state.sort }", "    query: { desc: true }\n"))).not.toThrow();
    // the keys come from another source: its own answer is not there until the order has been sent
    expect(fault(roster("{ page: $state.page, sort: $state.sort, sortable: $data.roster.sortable }"))).toContain("\"sortable\" is read before this source is asked, so it cannot come from its own answer ($data.roster)");
    expect(fault(`${roster("{ page: $state.page, sort: $state.sort, sortable: $data.mine.keys }")}  mine: { from: $data.roster, key: $param.kind }\n`)).toContain("cannot come from its own answer");
    expect(fault(roster("{ page: $state.page, sort: $state.sort, sortable: $data.nope }"))).toContain("\"$data.nope\" names no source of this page");
    // the table does not say it a second time
    expect(fault(KINDS + roster(DESC), TABLE(NAME, "    sortable: $data.kind.sortable\n"))).toContain("this table's source says which keys the server sorts by (paged: { sortable }): the table does not say it too");
  });
  test("a page with no parameter declares the read as it is sent at its default state", () => {
    const dir = app({ list: `page:\n  path: /list\n  title: T\n  description: D\ndata:\n  list:\n    api: /api/v1/list\n    paged: { page: $state.page, sort: $state.sort, order: desc }\nstate:\n  page: { type: number, default: 1 }\n  sort: { type: text, default: "-when" }\nlayout:\n  - widget: Table\n    rows: $data.list\n    key: id\n    cols:\n      - { head: Name, field: name, sort: true }\n` });
    expect(readFileSync(join(dir, "src/gen/pages.ts"), "utf8")).toContain(`reads: ["/api/v1/list?desc=true&limit=25&offset=0&sort=when"]`);
    expect(readFileSync(join(dir, "src/gen/pages/List.tsx"), "utf8")).toContain(`A.pagedQuery("offset", 25, state.page, state.sort, "desc")`);
  });
});

group("item 2: columns by kind or from data, and a source made from another's data", () => {
  test("a source made from another: the first item of a list that matches, or the entry of a map under a name", () => {
    const p = reads(`${KINDS}  columns: { from: $data.byKind, key: $param.kind }\n`);
    expect(p.data.kind).toMatchObject({ kind: "from", of: { op: "path", root: "data", path: ["kinds"] }, where: { op: "==" } });
    expect(p.data.columns).toMatchObject({ kind: "from", key: { op: "path", root: "param", path: ["kind"] } });
    expect(fault("  kinds: { api: /api/v1/dex/kinds }\n  kind: { from: $data.kinds }\n")).toContain("says which part of it: \"where\" (the first item of a list that matches: where: $item.kind == $param.kind) or \"key\" (the entry of a map under a name: key: $param.kind), one of the two");
    expect(fault("  kinds: { api: /api/v1/dex/kinds }\n  kind: { from: $data.kinds, where: $item.a == 1, key: a }\n")).toContain("one of the two");
    expect(fault("  kind: { from: $param.kind, key: a }\n")).toContain("\"from\" is another source's data ($data.kinds, or a part of it: $data.kinds.list)");
    expect(fault(`${KINDS}  again: { from: $data.kind, key: a }\n`)).toContain("\"from\" names a source that is read (static or api), not one made from another: \"kind\" is");
    expect(fault("  kinds: { api: /api/v1/dex/kinds }\n  kind: { from: $data.kinds, where: $item.kind == $param.kind, static: x }\n")).toContain("\"static\" is not something a source made from another has. It has from, where, key");
    // the pick itself
    const list = [{ kind: "eq", n: 1 }, { kind: "eq", n: 2 }, null, "junk", { kind: "flare" }];
    expect(R.pick(list, { where: (x) => R.eq(R.get(x, ["kind"]), "eq") })).toEqual({ kind: "eq", n: 1 });
    expect(R.pick(list, { where: (x) => R.eq(R.get(x, ["kind"]), "nope") })).toBeNull();
    expect(R.pick("not a list", { where: () => false })).toBeNull();
    const map = JSON.parse(`{"eq": [1], "flare": null, "__proto__": {"x": 1}, "constructor": 7}`) as unknown;
    expect(R.pick(map, { key: "eq" })).toEqual([1]);
    for (const k of ["flare", "nope", "", "constructor", "__proto__", "toString", null]) expect(R.pick(map, { key: k })).toBeNull();
    expect(R.pick([1, 2], { key: "0" })).toBeNull();
  });
  test("a column that is there while something of the page is so, never while something of a row is", () => {
    const cols = (reads(KINDS + roster(DESC), TABLE(`${NAME}      - { head: Place, field: place, when: "$param.kind == 'eq'" }\n`)).layout[0] as { props: { cols: { cols: { when?: unknown; key: string }[] } } }).props.cols.cols;
    expect(cols.map((c) => [c.key, !!c.when])).toEqual([["name", false], ["place", true]]);
    expect(fault(KINDS + roster(DESC), TABLE(`${NAME}      - { head: Place, field: place, when: $item.place }\n`))).toContain("\"$item\" is an item of a list");
    expect(fault(KINDS + roster(DESC), TABLE(`${NAME}      - { head: Place, field: place, when: $data.nope }\n`))).toContain("\"$data.nope\" names no source of this page");
  });
  test("columns from data: written alone, a binding, among the written ones", () => {
    const cols = (reads(`${KINDS}  columns: { from: $data.byKind, key: $param.kind }\n${roster(DESC)}`, TABLE(`${NAME}      - from: $data.columns\n`)).layout[0] as { props: { cols: { cols: Record<string, unknown>[] } } }).props.cols.cols;
    expect(cols[1]).toEqual({ from: { op: "path", root: "data", path: ["columns"] } });
    expect(fault(KINDS + roster(DESC), TABLE(`${NAME}      - { from: $data.byKind, head: X }\n`))).toContain("columns from data are written alone: \"- from: $data.columns\"");
    expect(fault(KINDS + roster(DESC), TABLE(`${NAME}      - from: [a, b]\n`))).toContain("\"from\" is the data that lists the columns ($data.columns)");
    expect(fault(KINDS + roster(DESC), TABLE(`${NAME}      - from: count($data.byKind)\n`))).toContain("\"from\" is the data that lists the columns ($data.columns)");   // data, not something worked out from it
    expect(fault(KINDS + roster(DESC), TABLE(`${NAME}      - from: $data.nope\n`))).toContain("\"$data.nope\" names no source of this page");
  });
  test("columns read from data are held to what a column is, and show each value by the format they name", () => {
    const cols = R.colsOf([
      { head: "Magnitude", field: "magnitude", format: "round:1", num: true, sort: true }, { head: "Place", field: "place", lead: true, wrap: true }, { head: "When", field: "start_utc", format: "date" },
      { head: "Deep", field: "summary.depth_km", format: "number" }, { head: "Size", field: "bytes", format: "bytes" }, { head: "Odd", field: "odd", format: "shout" },
      { head: "", field: "nohead" }, { head: "No field" }, { head: "Bad", field: "a b" }, { head: "Bad", field: "constructor.name" }, { head: "Twice", field: "place" }, null, "junk", { head: "<b>Markup</b>", field: "markup" },
    ]);
    expect(cols.map((c) => c.key)).toEqual(["magnitude", "place", "start_utc", "summary_depth_km", "bytes", "odd", "markup"]);
    expect(cols[0]).toMatchObject({ key: "magnitude", head: "Magnitude", num: true, sort: true });
    expect(cols[1]).toMatchObject({ lead: true, wrap: true });
    expect(cols[1]!.sort).toBeUndefined();
    const row = { magnitude: 6.25, place: "Reno", start_utc: "2026-11-24T00:00:00Z", summary: { depth_km: 12345 }, bytes: 2048, odd: "as it is", markup: "<i>x</i>" };
    expect(cols.map((c) => c.cell(row))).toEqual(["6.3", "Reno", R.fmt.date("2026-11-24T00:00:00Z"), R.fmt.number(12345), R.fmt.bytes(2048), "as it is", "<i>x</i>"]);   // words, drawn as text
    expect(cols[6]!.head).toBe("<b>Markup</b>");
    expect(cols[0]!.cell({})).toBe(R.fmt.round(undefined, 1));
    // where the server names the keys it sorts by, a column from data sorts only if its key is one
    expect(R.colsOf([{ head: "Magnitude", field: "magnitude", sort: true }, { head: "Name", field: "name" }], ["name"]).map((c) => [c.key, !!c.sort])).toEqual([["magnitude", false], ["name", true]]);
    for (const no of [null, "x", 7, {}]) expect(R.colsOf(no)).toEqual([]);
  });
  test("what the compiler writes for a roster that is one page file, which TypeScript accepts, strictly", () => {
    const dir = app({ roster: PAGE });
    const src = readFileSync(join(dir, "src/gen/pages/Roster.tsx"), "utf8"), lines = src.split("\n").map((l) => l.trim());
    // the data in the order the sources rest on each other: a read, what is made from it, then the read that waits on that
    const at = (s: string) => lines.findIndex((l) => l.startsWith(s));
    expect(at("const DATA: Record<string, unknown> = { byKind: data_byKind as unknown };")).toBeGreaterThan(0);
    expect(at(`DATA.columns = R.pick(DATA.byKind, { key: R.text(params["kind"]) });`)).toBeGreaterThan(at("const DATA:"));
    expect(at(`const api_kinds = A.useApi(A.apiAddress(["/api/v1/dex/kinds"]), { list: "" });`)).toBeGreaterThan(0);
    expect(at(`DATA.kind = R.pick(DATA.kinds, { where: (item) => R.eq(R.get(item, ["kind"]), R.text(params["kind"])) });`)).toBeGreaterThan(at("DATA.kinds = api_kinds.data;"));
    // the roster is not asked until the kinds are here: one request, with the order the server sorts by
    expect(at(`const api_roster = A.useApi(api_kinds.has ? A.apiAddress(["/api/v1/dex/", [R.text(params["kind"])]], { ...A.pagedQuery("offset", 50, state.page, state.sort, "desc", R.get(DATA.kind, ["sortable"])) }) : undefined, { list: "/slots" });`)).toBeGreaterThan(at("DATA.kind = "));
    // the table waits for both reads, and its arrow is the order that was sent
    expect(src).toContain("{api_kinds.has && api_roster.has ? (");
    expect(src).toContain(`sort: A.sortSent(state.sort, R.get(DATA.kind, ["sortable"])), onPage:`);
    expect(src).toContain(`...(R.eq(R.text(params["kind"]), "eq") ? [{ key: "place", head: R.words(`);
    expect(src).toContain("...R.colsOf(DATA.columns, sortable),");
    expect(src).toContain(`))(R.list(R.get(DATA.kind, ["sortable"])).map(R.text))}`);
    // a block that reads the picked kind waits for the list it is picked from
    expect(lines.filter((l) => l === "{api_kinds.has ? (").length).toBe(1);
    expect(accepted(dir, ["src/gen/pages/Roster.tsx"])).toEqual([]);
  }, 90_000);
});
