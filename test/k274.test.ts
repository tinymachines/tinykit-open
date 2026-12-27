// K274, what needs no browser.
//
//   1. a row written in the page file is shaped as rows from data are: a slot with no place is not pinned at 0, 0;
//   2. the map's centre from two values of the page's, or the map fitted to its points (lib/geo fitView);
//   3. lists inside a source read as a map: one that is no list is a failure, and none holding a row is said, not
//      drawn as empty widgets;
//   5. a row with no id is left out (it was kept with an empty one, and opened as picked);
//   6. shapes `as` could not reach: rows that are lists, and a map's entries as rows.
//
// holds 1, 2, 3 and 6 in a browser.
import { afterAll, describe as group, expect, test } from "bun:test";
import ts from "typescript";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PageFault } from "../bin/pagelang/fault";
import { writeGen } from "../bin/pagelang/gen";
import { readPage } from "../bin/pagelang/read";
import { FIT_ONE, fitView, MAX_K, projector, wholeEarth } from "../src/lib/geo";
import { fits, noRows, type ApiRead } from "../src/lib/pageapi";
import * as R from "../src/lib/pagerun";
import { REGISTRY } from "../src/registry/index";

const kit = join(import.meta.dir, "..");
const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
const HEAD = "page:\n  path: /dex/:kind/:id\n  title: T\n  description: D\ndata:\n  slot: { api: \"/api/v1/dex/{$param.kind}/{$param.id}\", label: the slot }\n";
const reads = (layout: string) => readPage(`${HEAD}layout:\n${layout}`, "src/pages/slot.page.yaml", "slot");
const fault = (layout: string): string => { try { reads(layout); } catch (e) { if (e instanceof PageFault) return e.what; throw e; } return "no fault: it read"; };
const MAP = (more: string) => `  - widget: GeoMap\n    label: A map\n${more}`;
function app(layout: string): string {
  const dir = mkdtempSync(join(tmpdir(), "kit-k274-")); temps.push(dir);
  mkdirSync(join(dir, "src/pages"), { recursive: true });
  writeFileSync(join(dir, "src/pages/slot.page.yaml"), `${HEAD}layout:\n${layout}`);
  writeGen(dir);
  return readFileSync(join(dir, "src/gen/pages/Slot.tsx"), "utf8");
}
const POINT = `{"id":"text!","lon":"number!","lat":"number!","label":"text","sub":"text?","href":"address?","tone":"text?","r":"number?"}`;
const read = (data: unknown, over: Partial<ApiRead> = {}): ApiRead => ({ state: "answered", data, has: true, fresh: true, why: null, empty: false, retryIn: 0, again: () => {}, ...over });

group("item 1: a row written in the page file is shaped as rows from data are", () => {
  test("a written pin whose place is a value of the page's goes through the same shaping, the value as it is", () => {
    const src = app(MAP("    points:\n      - { id: \"{$param.id}\", lon: $data.slot.lon, lat: $data.slot.lat, label: \"{$data.slot.name}\" }\n"));
    expect(src).toContain(`points={(R.records([{ id: R.text(params["id"]), lon: R.get(DATA.slot, ["lon"]), lat: R.get(DATA.slot, ["lat"]), label: R.get(DATA.slot, ["name"]) }], ${POINT}) as never)}`);
    // so a slot the API gives no place for has no pin, and one it does has its own
    expect(R.records([{ id: "s1", lon: undefined, lat: undefined, label: "No place" }], JSON.parse(POINT) as R.Shape)).toEqual([]);
    expect(R.records([{ id: "s1", lon: null, lat: 61.2, label: "Half a place" }], JSON.parse(POINT) as R.Shape)).toEqual([]);
    expect(R.records([{ id: "s1", lon: -150, lat: 61.2, label: "Anchorage" }], JSON.parse(POINT) as R.Shape)).toEqual([{ id: "s1", lon: -150, lat: 61.2, label: "Anchorage" }]);
  });
  test("rows inside a written row are shaped too, and a written row of numbers is as it was written", () => {
    const src = app(MAP("    lines:\n      - id: k\n        label: Katrina\n        fixes:\n          - { lon: $data.slot.lon, lat: 29, v: 150 }\n          - { lon: -85, lat: 30 }\n    points:\n      - { id: a, lon: -119.8, lat: 39.5, label: Reno }\n"));
    expect(src).toContain(`lines={(R.records([{ id: "k", label: R.words(`);
    expect(src).toContain(`fixes: [{ lon: R.get(DATA.slot, ["lon"]), lat: 29, v: 150 }, { lon: -85, lat: 30 }] }], {"id":"text!","label":"text","fixes":{"list":{"record":{"lon":"number!","lat":"number!","v":"number?","label":"text?"}}}}) as never)}`);
    expect(src).toMatch(/points=\{\(R\.records\(\[\{ id: "a", lon: -119\.8, lat: 39\.5, label: R\.words\([^)]*\) \}\], /);
  });
  test("a written row held to something only in the rows inside it is shaped too: a plot's series written out, a reading from the page", () => {
    const src = app("  - widget: Plot\n    label: P\n    series:\n      - name: Now\n        points:\n          - { x: 1, y: $data.slot.reading }\n");
    expect(src).toMatch(/series=\{\(R\.records\(\[\{ name: R\.words\([^)]*\), points: \[\{ x: 1, y: R\.get\(DATA\.slot, \["reading"\]\) \}\] \}\], \{"name":"text","points":\{"list":\{"record":\{"x":"moment","y":"number~",/);
  });
  test("a widget whose rows are held to nothing is written as it always was", () => {
    const src = app("  - widget: HBars\n    label: Counts\n    rows:\n      - { label: Wind, value: 12 }\n");
    expect(src).toMatch(/rows=\{\[\{ label: R\.words\([^)]*\), value: 12 \}\]\}/);
    expect(src).not.toContain("R.records(");
  });
});

group("item 2: the map's centre from data, or the map fitted to its points", () => {
  test("a centre is two numbers, each written or a value of the page's", () => {
    expect(() => reads(MAP("    center: [$data.slot.lon, $data.slot.lat]\n"))).not.toThrow();
    expect(() => reads(MAP("    center: [-119.8, $data.slot.lat]\n"))).not.toThrow();
    for (const bad of ["[a, b]", "[$data.slot.lon]", "[$data.slot.lon, north]", "[\"{$data.slot.lon|round}\", 1]"]) expect(fault(MAP(`    center: ${bad}\n`))).toContain("\"center\" is two numbers ([-119.8, 39.5])");
    expect(fault(MAP("    center: [$data.nope.lon, 1]\n"))).toContain("\"$data.nope\" names no source of this page");
    const src = app(MAP("    center: [$data.slot.lon, $data.slot.lat]\n    zoom: 6\n") + MAP("    center: [-119.8, 39.5]\n"));
    expect(src).toContain(`center={R.numberPair([R.get(DATA.slot, ["lon"]), R.get(DATA.slot, ["lat"])])}`);
    expect(src).toContain(`center={([-119.8, 39.5] as [number, number])}`);
    // a slot with no place gives no centre, and the map keeps its own; never a centre of 0, 0
    expect(R.numberPair([undefined, undefined])).toBeUndefined();
    expect(R.numberPair([null, 61.2])).toBeUndefined();
    expect(R.numberPair(["", ""])).toBeUndefined();
    expect(R.numberPair([-150, 61.2])).toEqual([-150, 61.2]);
  });
  test("a map fitted to what it shows: one place, several, either side of the date line, all round the Earth", () => {
    expect(REGISTRY.get("GeoMap")!.props.fit).toMatchObject({ type: "flag" });
    const w = 800, h = 400, whole = wholeEarth(w, h);
    // one place: centred on it, on the region about it (about 550 km each way, the kit's least span. Until then this line
    // held it to forty times the whole Earth, where no place name was near enough to say where the pin was.)
    const region = (Math.min(w, h) * 0.4) / Math.sin(FIT_ONE);
    expect(region).toBeGreaterThan(whole * 5);
    expect(region).toBeLessThan(whole * 40);
    expect(fitView([{ lon: -150, lat: 61.2 }], w, h)).toEqual({ lon: -150, lat: 61.2, k: region });
    // several: the middle of them, and every one inside the box with room to spare
    const reno = [{ lon: -119.81, lat: 39.53 }, { lon: -119.6, lat: 39.4 }, { lon: -120.1, lat: 39.7 }];
    const v = fitView(reno, w, h)!;
    expect(Math.abs(v.lon + 119.85)).toBeLessThan(0.2);
    expect(Math.abs(v.lat - 39.55)).toBeLessThan(0.2);
    const pr = projector(v, w, h);
    for (const p of reno) { const [x, y, near] = pr.at(p.lon, p.lat); expect(near).toBe(true); expect(Math.abs(x)).toBeLessThan(w / 2 - 20); expect(Math.abs(y)).toBeLessThan(h / 2 - 20); }
    expect(v.k).toBeGreaterThan(whole * 20);
    expect(v.k).toBeLessThanOrEqual(Math.min(MAX_K, whole * 400));
    // either side of the date line: centred on it, not on the far side of the Earth
    const fiji = fitView([{ lon: 179, lat: -17 }, { lon: -179, lat: -18 }], w, h)!;
    expect(Math.abs(Math.abs(fiji.lon) - 180)).toBeLessThan(0.1);
    // far apart: the whole Earth, centred between them
    expect(fitView([{ lon: -120, lat: 0 }, { lon: 40, lat: 0 }], w, h)!.k).toBe(whole);
    // across a continent: closer than the whole Earth, and both still in the box
    const wide = fitView([{ lon: -120, lat: 40 }, { lon: -75, lat: 40 }], w, h)!, wp = projector(wide, w, h);
    expect(wide.k).toBeGreaterThan(whole);
    for (const p of [{ lon: -120, lat: 40 }, { lon: -75, lat: 40 }]) { const [x, y] = wp.at(p.lon, p.lat); expect(Math.abs(x)).toBeLessThan(w / 2); expect(Math.abs(y)).toBeLessThan(h / 2); }
    // all round the Earth, or nothing at all: the map's own centre stands
    expect(fitView([{ lon: 0, lat: 0 }, { lon: 120, lat: 0 }, { lon: -120, lat: 0 }], w, h)).toBeNull();
    expect(fitView([], w, h)).toBeNull();
    // a place that is none is passed over
    expect(fitView([{ lon: -150, lat: 61.2 }, { lon: NaN, lat: 1 }, { lon: 10, lat: 9999 }], w, h)).toEqual({ lon: -150, lat: 61.2, k: region });
  });
});

group("item 3: lists inside a source read as a map", () => {
  test("a list that is there and is no list is a failure; empty or missing is not, and is told apart", () => {
    const lists = ["/series", "/slots"];
    expect(fits({ series: [1], slots: [] }, undefined, { map: true, lists })).toBe("ok");
    expect(fits({ name: "x" }, undefined, { map: true, lists })).toBe("ok");
    expect(fits({ series: null, slots: [] }, undefined, { map: true, lists })).toBe("ok");
    for (const no of [{ series: "soon" }, { slots: { a: 1 } }, { series: [1], slots: 7 }]) expect(fits(no, undefined, { map: true, lists })).toBe("list");
    expect(fits({ detail: "no such slot" }, undefined, { map: true, lists })).toBe("ok");   // a map of an error's words: its lists are missing, which noRows tells
    // none of them holds a row
    expect(noRows(read({ series: [], slots: null }), lists)).toBe(true);
    expect(noRows(read({ detail: "no such slot" }), lists)).toBe(true);
    expect(noRows(read({ series: [1], slots: [] }), lists)).toBe(false);
    expect(noRows(read({ series: [] }), [])).toBe(false);
    // not before the answer is here, and not of a snapshot or a last answer
    expect(noRows(read({ series: [] }, { state: "reading", fresh: false }), lists)).toBe(false);
    expect(noRows(read({ series: [] }, { fresh: false }), lists)).toBe(false);
  });
  test("the compiler says which lists a page reads inside a map; a widget whose own lists are empty is not drawn", () => {
    const src = app("  - widget: Plot\n    label: P\n    series: $data.slot.series\n  - widget: BinBars\n    label: B\n    names: [n]\n    bins: { each: $data.slot.months, as: { t: $item.m, v: $item.c } }\n");
    expect(src).toContain(`{ map: true, lists: ["/months","/series"] });`);
    expect(src).toContain(`{api_slot.has && !A.noRows(api_slot, ["/series"]) ? (`);
    expect(src).toContain(`{api_slot.has && !A.noRows(api_slot, ["/months"]) ? (`);
    // the page reads nothing but lists of the source: the kit's line says so when none holds a row
    expect(src).toMatch(/<ApiLine read=\{api_slot\} what=\{R\.words\([^)]*\)\} lists=\{\["\/months","\/series"\]\} \/>/);
    // a fact read beside the lists: the hollow widget is not drawn, and the line does not say there is nothing to show
    const facts = app("  - prose: \"{$data.slot.name}\"\n  - widget: Plot\n    label: P\n    series: $data.slot.series\n");
    expect(facts).toContain(`{api_slot.has && !A.noRows(api_slot, ["/series"]) ? (`);
    expect(facts).not.toMatch(/<ApiLine [^>]*lists=/);
    // a table has words of its own for no rows, and a panel is drawn whatever is in it
    const own = app("  - widget: Table\n    rows: $data.slot.rows\n    key: id\n    cols:\n      - { head: Name, field: name }\n  - panel:\n      - widget: Plot\n        label: P\n        series: $data.slot.series\n");
    expect(own).not.toContain("A.noRows(");
    expect(own).toContain(`lists: ["/rows","/series"] });`);
    // a map read as rows is a map: it is not held to be a list
    expect(app("  - widget: StackBars\n    label: S\n    series: [n]\n    days: { each: $data.slot.n_by_metric, entries: true, as: { t: $item.key, v: [$item.value] } }\n")).toContain(`{ map: true });`);
  });
});

group("item 5: a row with no id is left out", () => {
  test("a point, a track and a node need their id, and an edge its two ends", () => {
    expect(R.records([{ id: "", lon: 1, lat: 2, label: "no id" }, { lon: 1, lat: 2, label: "none at all" }, { id: "  ", lon: 1, lat: 2, label: "spaces" }, { id: 0, lon: 1, lat: 2, label: "a number is a name" }, { id: "a", lon: 1, lat: 2, label: "kept" }], JSON.parse(POINT) as R.Shape))
      .toEqual([{ id: "0", lon: 1, lat: 2, label: "a number is a name" }, { id: "a", lon: 1, lat: 2, label: "kept" }]);
    const shape = (w: string, prop: string) => JSON.stringify(((REGISTRY.get(w)!.props[prop]!.type as { list: { record: Record<string, { type: string; must?: boolean }> } }).list.record));
    expect(shape("GeoMap", "points")).toContain(`"id":{"type":"name","required":true,"must":true}`);
    expect(shape("GeoMap", "lines")).toContain(`"id":{"type":"name","required":true,"must":true}`);
    expect(shape("Graph", "nodes")).toContain(`"id":{"type":"name","required":true,"must":true}`);
    expect(shape("Graph", "edges")).toContain(`"from":{"type":"name","required":true,"must":true},"to":{"type":"name","required":true,"must":true}`);
    expect(R.records([{ from: "a", to: "" }, { from: "a", to: "b" }, { to: "b" }], { from: "text!", to: "text!", label: "text?" })).toEqual([{ from: "a", to: "b" }]);
  });
});

group("item 6: shapes `as` could not reach", () => {
  test("a row that is a list: its fields are read by their place", () => {
    const track = [[61.2, -150.0, 30], [62.0, -151.5, 45], "junk", null, [null, -152, 50]];
    const rows = R.rowsOf(R.each(track)).map((item) => ({ lon: R.get(item, ["1"]), lat: R.get(item, ["0"]), v: R.get(item, ["2"]) }));
    expect(R.records(rows, { lon: "number!", lat: "number!", v: "number?" })).toEqual([{ lon: -150, lat: 61.2, v: 30 }, { lon: -151.5, lat: 62, v: 45 }]);
    expect(() => reads(MAP("    lines:\n      - id: t\n        label: Track\n        fixes: { each: $data.slot.track, as: { lon: $item.1, lat: $item.0, v: $item.2 } }\n"))).not.toThrow();
  });
  test("a map's entries as rows, one an entry", () => {
    expect(R.entries({ wind: 12, hail: 3, tor: null })).toEqual([{ key: "wind", value: 12 }, { key: "hail", value: 3 }, { key: "tor", value: null }]);
    expect(R.entries(JSON.parse(`{"__proto__": 1, "constructor": 2, "toString": 3, "ok": 4}`))).toEqual([{ key: "ok", value: 4 }]);
    for (const no of [null, undefined, "x", 7, [1, 2]]) expect(R.entries(no)).toEqual([]);
    const src = app("  - widget: StackBars\n    label: S\n    series: [n]\n    days: { each: $data.slot.n_by_metric, entries: true, as: { t: $item.key, v: [$item.value] } }\n");
    expect(src).toContain(`days={(R.records(R.rowsOf(R.each(R.entries(R.get(DATA.slot, ["n_by_metric"])))).map((item) => ({ t: R.get(item, ["key"]), v: [R.num(R.get(item, ["value"]))] })), {"t":"text","v":{"list":"number","n":true}}) as never)}`);
    expect(fault("  - widget: StackBars\n    label: S\n    series: [n]\n    days: { each: $data.slot.n_by_metric, entries: yes please }\n")).toContain("\"entries\" is true or false: true reads a map as rows, one an entry, { key, value }");
  });
  test("TypeScript accepts a slot page that uses all of it, strictly", () => {
    const dir = mkdtempSync(join(tmpdir(), "kit-k274-")); temps.push(dir);
    mkdirSync(join(dir, "src/pages"), { recursive: true });
    writeFileSync(join(dir, "src/pages/slot.page.yaml"), `${HEAD}layout:\n${MAP("    fit: true\n    points:\n      - { id: \"{$param.id}\", lon: $data.slot.lon, lat: $data.slot.lat, label: \"{$data.slot.name}\" }\n")}${MAP("    center: [$data.slot.lon, $data.slot.lat]\n    lines:\n      - id: t\n        label: Track\n        fixes: { each: $data.slot.track, as: { lon: $item.1, lat: $item.0, v: $item.2 } }\n")}  - widget: StackBars\n    label: S\n    series: [n]\n    days: { each: $data.slot.n_by_metric, entries: true, as: { t: $item.key, v: [$item.value] } }\n`);
    writeGen(dir);
    const nm = join(kit, "node_modules");
    const program = ts.createProgram([join(dir, "src/gen/pages/Slot.tsx")], {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.ReactJSX, strict: true, noEmit: true, skipLibCheck: true,
      noUnusedLocals: true, noUnusedParameters: true, noUncheckedIndexedAccess: true, allowImportingTsExtensions: true, resolveJsonModule: true, lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
      types: [], baseUrl: kit, noUncheckedSideEffectImports: false,
      paths: { "@tinymachines/kit/lib/*": ["src/lib/*.ts"], "@tinymachines/kit/components/*": ["src/components/*.tsx"], "@tinymachines/kit/pages/*": ["src/pages/*.tsx"], "@tinymachines/kit/types/*": ["src/types/*.ts"], "@tinymachines/kit/styles/*": ["src/styles/*"],
        "react": [join(nm, "@types/react/index.d.ts")], "react/jsx-runtime": [join(nm, "@types/react/jsx-runtime.d.ts")], "zustand": [join(nm, "zustand")], "zustand/*": [join(nm, "zustand/*")], "marked": [join(nm, "marked")] },
    });
    expect(ts.getPreEmitDiagnostics(program).filter((d) => d.file && d.file.fileName.startsWith(dir)).map((d) => `${d.file!.getLineAndCharacterOfPosition(d.start ?? 0).line + 1}: ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`)).toEqual([]);
  }, 90_000);
});
