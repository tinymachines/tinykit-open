// The app language reads live data. What needs no browser:
//
//   1. an api source in a page file: what may be written and what is refused (bin/pagelang/read.ts); its address, one
//      inert part a value (lib/apiaddress.ts); one read and what comes of it (lib/pageapi.ts ask); what the compiler
//      writes, which TypeScript accepts (bin/pagelang/emit.ts); the read declared for the data-strict step (gen.ts);
//   2. server paging and sort: the paged source's query, the table's page from the answer (lib/pageapi.ts apiPage),
//      only the columns the answer says are sortable, and what a page file may not say twice.
//
// holds the states a reader meets, and the paging, in a browser against a stand-in API.
import { afterAll, describe as group, expect, test } from "bun:test";
import ts from "typescript";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PageFault } from "../bin/pagelang/fault";
import { compile, writeGen } from "../bin/pagelang/gen";
import { readPage } from "../bin/pagelang/read";
import { apiAddress, mayRead, pagedQuery, pathPart, retryAfter } from "../src/lib/apiaddress";
import { apiPage, ask, canSort, type ApiRead } from "../src/lib/pageapi";
import { REGISTRY } from "../src/registry/index";
import type { ApiSource } from "../src/types/page";

const kit = join(import.meta.dir, "..");
const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
const HEAD = "page:\n  path: /dex/:kind\n  title: T\n  description: D\n";
const STATE = "state:\n  q: { type: text }\n  page: { type: number, default: 1 }\n  sort: { type: text, default: \"-start\" }\n  picked: { type: set }\n";
const reads = (data: string, layout = "layout: []\n", head = HEAD) => readPage(`${head}data:\n${data}${STATE}${layout}`, "src/pages/x.page.yaml", "x");
const fault = (data: string, layout?: string): string => { try { reads(data, layout); } catch (e) { if (e instanceof PageFault) return e.what; throw e; } return "no fault: it read"; };
const TABLE = (rows: string, more = "") => `layout:\n  - widget: Table\n    rows: ${rows}\n    key: id\n${more}    cols:\n      - { head: Name, field: name }\n`;
const PAGED = "  roster:\n    api: \"/api/v1/dex/{$param.kind}\"\n    paged: { per: 25, page: $state.page, sort: $state.sort }\n    rows: /slots\n";
/** an app in a temp folder with these page files, compiled */
function app(pages: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "kit-k270-")); temps.push(dir);
  mkdirSync(join(dir, "src/pages"), { recursive: true }); mkdirSync(join(dir, "src/data"), { recursive: true });
  writeFileSync(join(dir, "src/data/things.ts"), "export const KINDS = [{ kind: \"quake\" }];\n");
  for (const [n, t] of Object.entries(pages)) writeFileSync(join(dir, `src/pages/${n}.page.yaml`), t);
  writeGen(dir);
  return dir;
}
const ROSTER = `${HEAD}data:\n  kinds: { api: /api/v1/dex/kinds, label: the kinds, snapshot: { static: things, export: KINDS } }\n${PAGED}    query: { q: $state.q }\n    label: the roster\n${STATE}layout:\n  - prose: Words that read nothing.\n  - widget: Stat\n    k: Kinds\n    v: "{count($data.kinds)|number}"\n  - panel:\n      - widget: Table\n        rows: $data.roster\n        key: slot_id\n        sortable: $data.roster.sortable\n        cols:\n          - { head: Name, field: name, link: "/dex/{$param.kind}/{$item.slot_id}" }\n          - { head: Started, field: start, format: date }\n`;
const INDEX = `page:\n  path: /dex\n  title: T\n  description: D\ndata:\n  kinds: { api: /api/v1/dex/kinds, query: { q: $state.q, family: eventdex }, pointer: /kinds }\n  unused: { api: /api/v1/never }\n  list:\n    api: /api/v1/list\n    paged: { page: $state.page, sort: $state.sort, as: page }\nstate:\n  q: { type: text, default: sun }\n  page: { type: number, default: 1 }\n  sort: { type: text, default: "-when" }\nlayout:\n  - each: $data.kinds\n    do:\n      - prose: "**{$item.kind}**"\n  - widget: Table\n    rows: $data.list\n    key: id\n    cols:\n      - { head: Name, field: name, sort: true }\n`;

group("item 1: an api source in a page file", () => {
  test("what a page file may write: a path with parameters and state, a query, a pointer, a label, a snapshot", () => {
    const p = reads("  kind:\n    api: \"/api/v1/dex/{$param.kind}/about\"\n    query: { q: $state.q, per: 5, live: true, sort: \"-n\" }\n    pointer: /summary\n    label: the kind\n    snapshot: { static: things, export: KINDS, pointer: /0 }\n");
    const d = p.data.kind as ApiSource;
    expect(d.kind).toBe("api");
    expect(d.path.parts).toEqual(["/api/v1/dex/", { expr: { op: "path", root: "param", path: ["kind"] }, formats: [] }, "/about"]);
    expect(d.query).toEqual({ q: { op: "path", root: "state", path: ["q"] }, per: { op: "lit", value: 5 }, live: { op: "lit", value: true }, sort: { op: "lit", value: "-n" } });
    expect(d.pointer).toBe("/summary");
    expect(d.label).toBe("the kind");
    expect(d.snapshot).toMatchObject({ kind: "static", module: "things", export: "KINDS", pointer: "/0" });
    expect(d.line).toBe(6);
  });
  test("nothing but a GET of a path on the app's own host can be written", () => {
    for (const other of ["https://other.example/api", "http://127.0.0.1:8112/api", "//other.example/api", "api/v1/things", "javascript:alert(1)", "{$param.kind}/x"])
      expect(fault(`  x: { api: "${other}" }\n`)).toContain("an api source is a path on the app's own host, from \"/\"");
    for (const key of ["method: POST", "body: x", "headers: { a: b }", "host: other.example", "credentials: include", "post: /api/v1/x"]) expect(fault(`  x:\n    api: /api/v1/x\n    ${key}\n`)).toContain("is not something an api source has. It has api, query, pointer, label, snapshot, paged, rows, total");
    expect(fault("  x: { api: \"/api/v1/x?kind=quake\" }\n")).toContain("has no \"?\" and no \"#\": what follows the path is written under \"query\"");
    expect(fault("  x: { api: \"/api/v1/x#top\" }\n")).toContain("has no \"?\" and no \"#\"");
    for (const odd of ["/api/../secret", "/api/./x", "/api\\\\x", "/api/a b"]) expect(fault(`  x: { api: "${odd}" }\n`)).toContain("plain parts with \"/\" between: no backslash, no space, and no part that is \".\" or \"..\"");
    expect(fault("  x: { mesh: things }\n")).toContain("\"mesh\" data is not in v0");
  });
  test("a value in the address is a parameter or a state, written as it is, and nothing else", () => {
    // A value of another source's data may stand in an address too (until then this line held that it was refused); what
    // is still refused is anything else, such as a value of a row
    expect(fault("  a: { static: things, export: KINDS }\n  x: { api: \"/api/v1/{$data.a}\" }\n")).toBe("no fault: it read");
    expect(fault("  x: { api: \"/api/v1/{$item.id}\" }\n")).toContain("and nothing else");
    expect(fault("  x: { api: \"/api/v1/{$param.kind|upper}\" }\n")).toContain("is written as it is: no formatter");
    expect(fault("  x: { api: \"/api/v1/{$param.nope}\" }\n")).toContain("\"$param.nope\" names no parameter of this page's path. Its parameters: kind");
    expect(fault("  x: { api: \"/api/v1/{$state.nope}\" }\n")).toContain("\"$state.nope\" names no state of this page");
    expect(fault("  x: { api: \"/api/v1/{$state.picked}\" }\n")).toContain("takes a state that is words or a number, and \"picked\" is a set");
    expect(fault("  x: { api: \"/api/v1/{$param.kind}{$state.q}\" }\n")).toContain("two values in an api source's path have \"/\" between them");
    expect(fault("  x:\n    api: /api/v1/x\n    query: { q: $data.x }\n")).toContain("cannot come from the source's own answer ($data.x)");   // Another source's data may; its own may not
    expect(fault("  x:\n    api: /api/v1/x\n    query: { q: $item.x }\n")).toContain("the query value \"q\" is written, or is a parameter");
    expect(fault("  x:\n    api: /api/v1/x\n    query: { \"a b\": 1 }\n")).toContain("a query key is letters, digits, . - and _");
    expect(fault("  x:\n    api: /api/v1/x\n    query: { q: [1, 2] }\n")).toContain("a query value is written, or is a parameter or a state, not a list");
    expect(fault("  x:\n    api: /api/v1/x\n    snapshot: { api: /api/v1/y }\n")).toContain("is not something a source has");
  });
  test("the address: each value is one part of the path, and one that cannot be asks nothing", () => {
    expect(apiAddress(["/api/v1/dex/", ["quake"]])).toBe("/api/v1/dex/quake");
    expect(apiAddress(["/api/v1/dex/", ["a/b"], "/", ["x?y=1#z"]])).toBe("/api/v1/dex/a%2Fb/x%3Fy%3D1%23z");
    expect(apiAddress(["/api/v1/dex/", ["//other.example/x"]])).toBe("/api/v1/dex/%2F%2Fother.example%2Fx");
    expect(apiAddress(["/api/v1/dex/", ["\\other.example"]])).toBe("/api/v1/dex/%5Cother.example");
    expect(apiAddress(["/api/v1/dex/", ["tornado-2011_04.a~b"]])).toBe("/api/v1/dex/tornado-2011_04.a~b");
    expect(apiAddress(["/api/v1/dex/", [42]])).toBe("/api/v1/dex/42");
    // a part a browser reads as "the folder above" would drop a part of the path: nothing is asked
    for (const v of ["..", ".", "", "%2e%2e", "%2E.", ".%2e", "%2e", null, undefined]) { expect(pathPart(v)).toBeNull(); expect(apiAddress(["/api/v1/dex/", [v], "/secret"])).toBeNull(); }
    expect(pathPart("...")).toBe("...");
    expect(pathPart("a..b")).toBe("a..b");
    // the query: each value encoded, an empty one left out, in the order written
    expect(apiAddress(["/api/v1/x"], { q: "a b&c=d", kind: "", n: 0, live: false, none: null, k: "é" })).toBe("/api/v1/x?q=a+b%26c%3Dd&n=0&live=false&k=%C3%A9");
    expect(apiAddress(["/api/v1/x"], {})).toBe("/api/v1/x");
  });
  test("what may be asked: a path on this host, as the browser will read it", () => {
    const here = "https://stage.example";
    for (const ok of ["/api/v1/x", "/api/v1/x?q=1", "/a%2F%2Fb"]) expect(mayRead(ok, here)).toBe(true);
    for (const no of ["//other.example/x", "https://other.example/x", "/\\other.example/x", "\\\\other.example", "/a\tb", "/a\nb", "api/v1/x", "", "javascript:alert(1)"]) expect(mayRead(no, here)).toBe(false);
  });
  test("one read: a same-origin GET and nothing else, and what comes of each answer", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const answers = (r: () => Response | Promise<Response>) => ((url: string, init: RequestInit) => { seen.push({ url, init }); return Promise.resolve(r()); }) as unknown as typeof fetch;
    const sig = new AbortController().signal, here = "https://stage.example";
    expect(await ask("/api/v1/x", here, sig, answers(() => Response.json({ a: 1 })))).toEqual({ ok: true, data: { a: 1 } });
    expect(seen[0]!.url).toBe("/api/v1/x");
    expect(seen[0]!.init).toMatchObject({ method: "GET", credentials: "same-origin", redirect: "error" });
    expect(seen[0]!.init.body).toBeUndefined();
    expect(await ask("/api/v1/x", here, sig, answers(() => new Response("no", { status: 500 })))).toEqual({ ok: false, why: { code: "status", status: 500 } });
    expect(await ask("/api/v1/x", here, sig, answers(() => new Response("no", { status: 404 })))).toEqual({ ok: false, why: { code: "status", status: 404 } });
    expect(await ask("/api/v1/x", here, sig, answers(() => new Response("slow down", { status: 429, headers: { "Retry-After": "7" } })))).toEqual({ ok: false, why: { code: "status", status: 429 }, retry: 7 });
    expect(await ask("/api/v1/x", here, sig, answers(() => new Response("slow down", { status: 429 })))).toEqual({ ok: false, why: { code: "status", status: 429 }, retry: 10 });
    expect(await ask("/api/v1/x", here, sig, answers(() => new Response("<html>not data</html>", { status: 200 })))).toEqual({ ok: false, why: { code: "shape" } });
    expect(await ask("/api/v1/x", here, sig, (() => Promise.reject(new TypeError("failed to fetch"))) as unknown as typeof fetch)).toEqual({ ok: false, why: { code: "network" } });
    // an address a page may not read is never asked
    const before = seen.length;
    for (const no of ["//other.example/x", "https://other.example/x", "/\\other.example/x"]) expect(await ask(no, here, sig, answers(() => Response.json({})))).toEqual({ ok: false, why: { code: "address" } });
    expect(seen.length).toBe(before);
  });
  test("how long to wait: Retry-After as seconds or a date, held to 1 s .. 5 min, 10 s when the server names none", () => {
    expect(retryAfter("7")).toBe(7);
    expect(retryAfter(null)).toBe(10);
    expect(retryAfter("soon")).toBe(10);
    expect(retryAfter("0")).toBe(1);
    expect(retryAfter("86400")).toBe(300);
    expect(retryAfter("Wed, 02 Dec 2026 00:00:30 GMT", Date.parse("2026-12-02T00:00:00Z"))).toBe(30);
    expect(retryAfter("Wed, 02 Dec 2026 00:00:00 GMT", Date.parse("2026-12-02T01:00:00Z"))).toBe(1);
  });
  test("what the compiler writes: the read, the kit's line above the first block that reads it, the block once there is something to draw", () => {
    const dir = app({ roster: ROSTER, plain: "page:\n  path: /plain\n  title: T\n  description: D\ndata:\n  kinds: { static: things, export: KINDS }\nlayout:\n  - prose: \"{count($data.kinds)}\"\n" });
    const src = readFileSync(join(dir, "src/gen/pages/Roster.tsx"), "utf8"), lines = src.split("\n");
    expect(src).toContain(`const api_kinds = A.useApi(A.apiAddress(["/api/v1/dex/kinds"]), { snapshot: snap_kinds as unknown });`);
    expect(src).toContain(`const api_roster = A.useApi(A.apiAddress(["/api/v1/dex/", [R.text(params["kind"])]], { q: state.q, ...A.pagedQuery("offset", 25, state.page, state.sort) }), { list: "/slots" });`);   // And what the answer is read as, its rows a list
    expect(src).toContain(`import { KINDS as snap_kinds } from "../../data/things";`);
    expect(src).toContain(`const DATA = { kinds: api_kinds.data, roster: api_roster.data };`);
    // the line of each source once, above the block that first reads it; a block that reads nothing is as it was
    const at = (s: string) => lines.findIndex((l) => l.includes(s));
    expect(lines.filter((l) => l.includes("<ApiLine ")).length).toBe(2);
    expect(at(`<ApiLine read={api_kinds} what={R.words(`)).toBeGreaterThan(at("Words that read nothing."));
    expect(at("{api_kinds.has ? (")).toBe(at("<ApiLine read={api_kinds}") + 1);
    expect(at("{api_roster.has ? (")).toBe(at("<ApiLine read={api_roster}") + 1);
    expect(lines[at("Words that read nothing.")]!.startsWith("        <Markdown ")).toBe(true);
    // no fetch, no method and no other host is written anywhere: the read is the kit's
    expect(src).not.toMatch(/fetch\(|XMLHttpRequest|https?:\/\//);
    // a source two blocks read has one line, above the first of them, and both blocks wait for it
    const twice = readFileSync(join(app({ twice: "page:\n  path: /twice\n  title: T\n  description: D\ndata:\n  kinds: { api: /api/v1/dex/kinds }\nlayout:\n  - prose: \"First: {count($data.kinds)}\"\n  - prose: \"Second: {count($data.kinds)}\"\n" }), "src/gen/pages/Twice.tsx"), "utf8").split("\n");
    expect(twice.filter((l) => l.includes("<ApiLine ")).length).toBe(1);
    expect(twice.filter((l) => l.includes("{api_kinds.has ? (")).length).toBe(2);
    expect(twice.findIndex((l) => l.includes("<ApiLine "))).toBeLessThan(twice.findIndex((l) => l.includes("First: ")));
    // a page of static data alone is written as it always was
    const plain = readFileSync(join(dir, "src/gen/pages/Plain.tsx"), "utf8");
    expect(plain).not.toMatch(/pageapi|ApiLine|useApi/);
    expect(plain).toContain("\nconst DATA = { kinds: data_kinds as unknown };\n");
  });
  test("TypeScript accepts what is written for api sources and a server-paged table, strictly, with nothing unused", () => {
    const dir = app({ roster: ROSTER, index: INDEX });
    const files = ["src/gen/pages/Roster.tsx", "src/gen/pages/Index.tsx", "src/gen/pages.ts", "src/gen/routes.tsx"].map((f) => join(dir, f));
    const nm = join(kit, "node_modules");
    const program = ts.createProgram(files, {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.ReactJSX, strict: true, noEmit: true, skipLibCheck: true,
      noUnusedLocals: true, noUnusedParameters: true, noUncheckedIndexedAccess: true, allowImportingTsExtensions: true, resolveJsonModule: true, lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
      types: [], baseUrl: kit, noUncheckedSideEffectImports: false,
      paths: { "@tinymachines/kit/lib/*": ["src/lib/*.ts"], "@tinymachines/kit/components/*": ["src/components/*.tsx"], "@tinymachines/kit/types/*": ["src/types/*.ts"], "@tinymachines/kit/styles/*": ["src/styles/*"],
        "react": [join(nm, "@types/react/index.d.ts")], "react/jsx-runtime": [join(nm, "@types/react/jsx-runtime.d.ts")], "zustand": [join(nm, "zustand")], "zustand/*": [join(nm, "zustand/*")], "marked": [join(nm, "marked")] },
    });
    const own = ts.getPreEmitDiagnostics(program).filter((d) => d.file && d.file.fileName.startsWith(dir));
    expect(own.map((d) => `${d.file!.fileName.slice(dir.length + 1)}:${d.file!.getLineAndCharacterOfPosition(d.start ?? 0).line + 1}: ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`)).toEqual([]);
  }, 60_000);
  test("a declared read counts for the data-strict step: the page table's entry says what the page asks at its default state", () => {
    const dir = app({ roster: ROSTER, index: INDEX });
    const table = readFileSync(join(dir, "src/gen/pages.ts"), "utf8");
    // the query's keys in order, as the step writes a read (the page file says q before family); a source no block reads
    // is never asked, and is not declared
    expect(table).toContain(`{ path: "/dex", title: "T", description: "D", index: true, card: "plain", reads: ["/api/v1/dex/kinds?family=eventdex&q=sun","/api/v1/list?page=1&per=25&sort=-when"] },`);
    expect(table).not.toContain("/api/v1/never");
    // a page whose path has a parameter has no one address to open: it declares none
    expect(table).toContain(`{ path: "/dex/:kind", title: "T", description: "D", index: true, card: "plain" },`);
  });
  test("a snapshot's module and export are held, as a static source's are", () => {
    const text = `${HEAD}data:\n  kinds: { api: /api/v1/dex/kinds, snapshot: { static: things, export: NOPE } }\nlayout: []\n`;
    expect(() => compile([{ name: "x", file: "src/pages/x.page.yaml", text }], app({}))).toThrow(/the source "kinds" names the export "NOPE" of src\/data\/things\.ts, which has none of that name/);
  });
});

group("item 2: server paging and sort for a list from an api source", () => {
  test("what a paged source may write, and what it may not say twice", () => {
    const d = reads(PAGED).data.roster as ApiSource;
    expect(d.paged).toEqual({ per: 25, page: "page", sort: "sort", as: "offset", rows: "/slots", total: "/total" });
    expect((reads("  r:\n    api: /api/v1/r\n    paged: { page: $state.page, as: page }\n").data.r as ApiSource).paged).toEqual({ per: 25, page: "page", as: "page", rows: "/rows", total: "/total" });
    expect(fault("  r:\n    api: /api/v1/r\n    paged: { sort: $state.sort }\n")).toContain("a paged source needs \"page\": the state that keeps the page");
    expect(fault("  r:\n    api: /api/v1/r\n    paged: { page: $state.q }\n")).toContain("\"page\" is the state that keeps the page: a number state, and \"q\" is a text");
    expect(fault("  r:\n    api: /api/v1/r\n    paged: { page: 3 }\n")).toContain("\"page\" is the state that keeps the page ($state.page), one of this page's");
    expect(fault("  r:\n    api: /api/v1/r\n    paged: { page: $state.page, sort: $state.picked }\n")).toContain("a text or a one-of state, and \"picked\" is a set");
    for (const per of ["0", "501", "2.5", "many"]) expect(fault(`  r:\n    api: /api/v1/r\n    paged: { page: $state.page, per: ${per} }\n`)).toContain("\"per\" is rows a page: a whole number from 1 to 500");
    expect(fault("  r:\n    api: /api/v1/r\n    paged: { page: $state.page, as: cursor }\n")).toContain("offset (limit and offset) or page (page and per), not \"cursor\"");
    expect(fault("  r:\n    api: /api/v1/r\n    query: { limit: 5 }\n    paged: { page: $state.page }\n")).toContain("a paged source writes \"limit\" itself (limit, offset, sort)");
    expect(fault("  r:\n    api: /api/v1/r\n    query: { per: 5 }\n    paged: { page: $state.page, as: page }\n")).toContain("a paged source writes \"per\" itself (page, per, sort)");
    expect(fault("  r:\n    api: /api/v1/r\n    pointer: /x\n    paged: { page: $state.page }\n")).toContain("a paged source has \"rows\" and \"total\"");
    expect(fault("  r:\n    api: /api/v1/r\n    rows: /slots\n")).toContain("\"rows\" is a paged source's pointer: this source has no \"paged\"");
  });
  test("a table over a paged source: the source keeps the page and the order, and the table says neither", () => {
    expect(() => reads(PAGED, TABLE("$data.roster"))).not.toThrow();
    expect(fault(PAGED, TABLE("$data.roster", "    page: $state.page\n    on: { page: { set: { page: $event } } }\n"))).toContain("this table's rows are a paged source, which keeps \"page\" itself");
    expect(fault(PAGED, TABLE("$data.roster", "    per: 10\n"))).toContain("which keeps \"per\" itself");
    expect(fault(PAGED, TABLE("{ each: $data.roster, where: $item.live }"))).toContain("\"roster\" is a paged source: the server narrows and orders it, a page at a time. A table takes it whole (rows: $data.roster)");
    expect(fault("  a: { static: things, export: KINDS }\n", TABLE("$data.a", "    sortable: [name]\n"))).toContain("\"sortable\" is the list of keys a server sorts by: it goes with rows that are a paged source");
    const noSort = "  r:\n    api: /api/v1/r\n    paged: { page: $state.page }\n";
    expect(fault(noSort, "layout:\n  - widget: Table\n    rows: $data.r\n    key: id\n    cols:\n      - { head: Name, field: name, sort: true }\n")).toContain("a column that sorts needs the source's \"sort\"");
    expect(REGISTRY.get("Table")!.props.sortable).toMatchObject({ type: { list: "name" }, bind: true });
    expect(REGISTRY.get("Table")!.what).toContain("server-paged");
  });
  test("the paged part of the address: limit and offset, or page and per, and the order where there is one", () => {
    expect(pagedQuery("offset", 25, 1, "-start")).toEqual({ limit: 25, offset: 0, sort: "-start" });
    expect(pagedQuery("offset", 25, 7, "name")).toEqual({ limit: 25, offset: 150, sort: "name" });
    expect(pagedQuery("page", 10, 3, "")).toEqual({ page: 3, per: 10 });
    // a page that is not one is page 1; an order that is not a key is left out
    for (const odd of [0, -4, "x", null, 2.9 - 2]) expect(pagedQuery("offset", 25, odd, "")).toEqual({ limit: 25, offset: 0 });
    for (const odd of ["a b", "name;drop", "--x", "a&b=c", "x".repeat(61)]) expect(pagedQuery("offset", 25, 1, odd)).toEqual({ limit: 25, offset: 0 });
    expect(apiAddress(["/api/v1/dex/", ["quake"]], { q: "reno", ...pagedQuery("offset", 25, 3, "-mag") })).toBe("/api/v1/dex/quake?q=reno&limit=25&offset=50&sort=-mag");
  });
  test("the table's page from the answer: its rows and total by pointer, Previous and Next, a head that sorts", () => {
    const read = (over: Partial<ApiRead> = {}): ApiRead => ({ state: "answered", data: { total: 6645, slots: [{ id: "a" }, { id: "b" }] }, has: true, fresh: true, why: null, retryIn: 0, again: () => {}, ...over });
    const went: (number | string)[] = [];
    const page = (r: ApiRead, at: unknown, sort: unknown = "-start") => apiPage(r, { rows: "/slots", total: "/total", per: 25, page: at, sort, onPage: (n) => went.push(n), onSort: (s) => went.push(s) });
    const p = page(read(), 7);
    expect([p.rows.length, p.total, p.pages, p.page, p.per, p.sort, p.dir, p.busy, p.read, p.error]).toEqual([2, 6645, 266, 7, 25, "start", "desc", false, true, null]);
    p.go(8); p.go(7); p.go(9999); p.go(0);
    expect(went).toEqual([8, 266, 1]);          // the same page is no press; past either end is the end
    went.length = 0;
    p.sortBy("name"); p.sortBy("start");
    page(read(), 1, "start").sortBy("start");
    expect(went).toEqual(["name", "start", "-start"]);   // a new head low to high; the same head again turns it round
    // while the next page is read the last answer's rows stay, and the table says it is busy; the read's own states
    // are the kit's line's to say, so the table has no error of its own
    expect(page(read({ state: "reading", fresh: false }), 2).busy).toBe(true);
    expect(page(read({ state: "slow", fresh: false }), 2).busy).toBe(true);
    expect(page(read({ state: "failed", fresh: false, why: { code: "status", status: 500 } }), 2).error).toBeNull();
    // an answer with no total: as many as it holds; one that is no list: none
    expect(page(read({ data: { slots: [1, 2, 3] } }), 1).total).toBe(3);
    expect(page(read({ data: { total: "many", slots: "x" } }), 1).rows).toEqual(["x"]);
    expect(page(read({ data: null, has: false }), 1).read).toBe(false);
  });
  test("only the columns the answer says are sortable have a head that sorts", () => {
    expect(canSort(["start_utc", "name", "n_obs"], "name")).toBe(true);
    expect(canSort(["start_utc", "name"], "mag")).toBe(false);
    expect(canSort(undefined, "name")).toBe(false);
    expect(canSort("name", "name")).toBe(true);
    const src = readFileSync(join(app({ roster: ROSTER }), "src/gen/pages/Roster.tsx"), "utf8");
    expect(src).toContain(`{ key: "name", head: R.words("pg.roster.dcd1d522", "Name"), sort: A.canSort(sortable, "name"), cell:`);
    expect(src).toContain(`))(R.list(R.get(DATA.roster, ["sortable"])).map(R.text))}`);
    expect(src).toContain(`server={A.apiPage(api_roster, { rows: "/slots", total: "/total", per: 25, page: state.page, sort: state.sort, onPage: (page) => set({ page }), onSort: (sort) => set({ sort, page: 1 }) })}`);
  });
});
