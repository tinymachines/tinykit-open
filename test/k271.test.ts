// K271, item 1, what needs no browser: the registry's five new widgets and the types they need (two numbers, a number
// or words, a map keyed by name, lists inside rows, an event that carries a record), and the row shaping that lets an
// api answer's rows feed a widget's own field names (a list prop's each with `as`). test/registry.test.ts holds each
// entry to its widget's TypeScript; draws them in a browser.
import { afterAll, describe as group, expect, test } from "bun:test";
import ts from "typescript";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PageFault } from "../bin/pagelang/fault";
import { writeGen } from "../bin/pagelang/gen";
import { readPage } from "../bin/pagelang/read";
import { reference } from "../bin/pagelang/reference";
import { fits } from "../src/lib/pageapi";
import * as R from "../src/lib/pagerun";
import { REGISTRY } from "../src/registry/index";

const kit = join(import.meta.dir, "..");
const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
const HEAD = "page:\n  path: /dex/:kind\n  title: T\n  description: D\ndata:\n  roster: { api: \"/api/v1/dex/{$param.kind}\" }\n  types: { static: things, export: TYPES }\nstate:\n  picked: { type: text }\n";
const reads = (layout: string) => readPage(`${HEAD}layout:\n${layout}`, "src/pages/x.page.yaml", "x");
const fault = (layout: string): string => { try { reads(layout); } catch (e) { if (e instanceof PageFault) return e.what; throw e; } return "no fault: it read"; };
const MAP = (more: string) => `  - widget: GeoMap\n    label: A map\n${more}`;
const PAGE = `${HEAD}layout:
  - widget: GeoMap
    label: "Every located slot of {$param.kind}"
    center: [-119.8, 39.5]
    zoom: 6
    picked: $state.picked
    points:
      each: $data.roster.slots
      where: $item.mag >= 4
      as: { id: $item.slot_id, lon: $item.lon, lat: $item.lat, label: $item.name, sub: "{$item.start_utc|date}", href: "/dex/{$param.kind}/{$item.slot_id}", tone: "{$item.status|map:reviewed=teal,*=ochre}", r: $item.mag }
    lines: $data.roster.tracks
    scale: { min: 25, max: 150, unit: kt, label: Wind }
    on:
      pick: { set: { picked: $event.id } }
  - widget: Plot
    label: Magnitude against time
    x: { kind: time }
    y: { label: Magnitude, min: 4, max: 8 }
    refs:
      - { at: 6.5, label: M6.5 }
    marks:
      - { at: "2026-11-24T00:00:00Z", label: A landfall }
    series: $data.roster.series
  - widget: BinBars
    label: Slots by month
    names: [slots]
    bins: { each: $data.roster.months, as: { t: $item.month, v: $item.counts } }
    marks:
      - { at: 4, label: May }
  - widget: StackBars
    label: Tests
    series: [US, USSR]
    step: [year, years]
    days: $data.roster.years
  - widget: Graph
    label: The knowledge graph
    nodes: { each: $data.roster.nodes, as: { id: $item.id, label: $item.title, type: $item.kind } }
    edges: $data.roster.edges
    types: $data.types
    verdicts:
      supports: { label: Supports, line: solid, tone: teal }
      contradicts: { label: Contradicts, line: dashed, tone: alert }
`;
function app(pages: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), "kit-k271-")); temps.push(dir);
  mkdirSync(join(dir, "src/pages"), { recursive: true }); mkdirSync(join(dir, "src/data"), { recursive: true });
  writeFileSync(join(dir, "src/data/things.ts"), "export const TYPES = { paper: { label: \"Paper\", tone: \"blue\" } };\n");
  for (const [n, t] of Object.entries(pages)) writeFileSync(join(dir, `src/pages/${n}.page.yaml`), t);
  writeGen(dir);
  return dir;
}

group("item 1: the registry gains GeoMap, Plot, Graph, StackBars and BinBars", () => {
  test("the five are in the registry, with what each needs and what a page file cannot say of it", () => {
    for (const n of ["GeoMap", "Plot", "Graph", "StackBars", "BinBars"]) expect(REGISTRY.has(n)).toBe(true);
    const geo = REGISTRY.get("GeoMap")!;
    expect(Object.keys(geo.props)).toEqual(["label", "points", "many", "lines", "areas", "scale", "center", "zoom", "height", "fit", "picked"]);   // one pin (points) and many; fit, areas
    expect(geo.props.center!.type).toBe("number-pair");
    expect(geo.events.pick).toMatchObject({ prop: "onPick", gives: "record" });
    expect(geo.left).toEqual(["className", "noPlace"]);   // A page file's map always says when it has nothing to show; the page does not choose
    expect(REGISTRY.get("Plot")!.props.series!.required).toBe(true);
    expect(REGISTRY.get("Graph")!.props.types!.type).toHaveProperty("map");
    expect(REGISTRY.get("BinBars")!.left).toEqual(["fmt"]);
    // the doc's reference says them, and what is inside a row that holds a list
    const ref = reference();
    for (const n of ["GeoMap", "Plot", "Graph", "StackBars", "BinBars"]) expect(ref).toContain(`### ${n}\n`);
    expect(ref).toContain("| `center` | two numbers | no | yes |");
    expect(ref).toContain("| `series` | a list of maps: name, points (a list of maps: x, y, label?, id?, lo?, hi?, href?), axis?, kind?, colour?, dash?, labels? | yes | yes |");
    expect(ref).toContain("| `types` | a map keyed by name, each a map: label, tone? | no | yes |");
    expect(ref).toContain("`pick` (`$event` is a record: one field of it is read, `$event.id`)");
  });
  test("a page that feeds all five from an api answer reads, and TypeScript accepts what is written, strictly", () => {
    const dir = app({ kind: PAGE });
    const src = readFileSync(join(dir, "src/gen/pages/Kind.tsx"), "utf8");
    // each item made a row of the widget's: a value of the item goes in as it is, for the shaping to hold
    expect(src).toContain(`points={(R.records(R.rowsOf(R.each(R.get(DATA.roster, ["slots"]), { where: (item) => R.ge(R.get(item, ["mag"]), 4) })).map((item) => ({ id: R.get(item, ["slot_id"]), lon: R.get(item, ["lon"]), lat: R.get(item, ["lat"]), label: R.get(item, ["name"]), sub: R.fmt.date(R.get(item, ["start_utc"])), href: R.address(["/dex/", encodeURIComponent(R.text(params["kind"])), "/", encodeURIComponent(R.text(R.get(item, ["slot_id"])))].join("")),`);
    expect(src).toContain(`{"id":"text!","lon":"number!","lat":"number!","label":"text","sub":"text?","href":"address?","tone":"text?","r":"number?"}) as never)}`);   // A row must have its id too
    expect(src).toContain(`center={([-119.8, 39.5] as [number, number])}`);
    expect(src).toContain(`onPick={(event: unknown) => set({ picked: R.text(R.get(event, ["id"])) })}`);
    expect(src).toContain(`{"name":"text","points":{"list":{"record":{"x":"moment","y":"number~","label":"text?","id":"text?","lo":"number?","hi":"number?","href":"own?"}}},"axis":"text?","kind":"text?","colour":"number?","dash":"text?","labels":"flag?"}`);
    expect(src).toContain(`days={(R.records(R.get(DATA.roster, ["years"]), {"t":"text","v":{"list":"number","n":true}}) as never)}`);
    expect(src).toContain(`types={(R.mapOf(DATA.types, {"record":{"label":"text","tone":"text?"}}) as never)}`);
    expect(src).toContain(`verdicts={{ "supports": { label: R.words(`);
    const nm = join(kit, "node_modules");
    const program = ts.createProgram([join(dir, "src/gen/pages/Kind.tsx")], {
      target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.ReactJSX, strict: true, noEmit: true, skipLibCheck: true,
      noUnusedLocals: true, noUnusedParameters: true, noUncheckedIndexedAccess: true, allowImportingTsExtensions: true, resolveJsonModule: true, lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
      types: [], baseUrl: kit, noUncheckedSideEffectImports: false,
      paths: { "@tinymachines/kit/lib/*": ["src/lib/*.ts"], "@tinymachines/kit/components/*": ["src/components/*.tsx"], "@tinymachines/kit/types/*": ["src/types/*.ts"], "@tinymachines/kit/styles/*": ["src/styles/*"],
        "react": [join(nm, "@types/react/index.d.ts")], "react/jsx-runtime": [join(nm, "@types/react/jsx-runtime.d.ts")], "zustand": [join(nm, "zustand")], "zustand/*": [join(nm, "zustand/*")], "marked": [join(nm, "marked")] },
    });
    const own = ts.getPreEmitDiagnostics(program).filter((d) => d.file && d.file.fileName.startsWith(dir));
    expect(own.map((d) => `${d.file!.fileName.slice(dir.length + 1)}:${d.file!.getLineAndCharacterOfPosition(d.start ?? 0).line + 1}: ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`)).toEqual([]);
  }, 90_000);
  test("the new types, as a page file may write them and as it may not", () => {
    expect(() => reads(MAP("    center: [-119.8, 39.5]\n"))).not.toThrow();
    for (const bad of ["[1]", "[1, 2, 3]", "[a, b]", "5", "\"1,2\""]) expect(fault(MAP(`    center: ${bad}\n`))).toContain("\"center\" is two numbers ([-119.8, 39.5])");
    expect(fault(MAP("    center: \"{$param.kind|upper}\"\n"))).toContain("\"center\" is two numbers ([-119.8, 39.5]), and text with a formatter in it gives words");
    // a number or words, either way: a plot's mark at a moment or at a value
    expect(() => reads("  - widget: Plot\n    label: P\n    series: $data.roster.series\n    marks:\n      - { at: \"2026-11-24\", label: A }\n      - { at: 7, label: B }\n")).not.toThrow();
    expect(fault("  - widget: Plot\n    label: P\n    series: $data.roster.series\n    marks:\n      - { at: [1], label: A }\n")).toContain("\"at\" is a date as words, or a number, not a list");
    // a map keyed by name: each entry held to the map's type
    expect(fault("  - widget: Graph\n    label: G\n    nodes: $data.roster.nodes\n    edges: $data.roster.edges\n    types:\n      paper: { label: Paper, tone: crimson }\n")).toContain("\"tone\" is one of blue, ochre, teal, deep, grey, alert, not \"crimson\"");
    expect(fault("  - widget: Graph\n    label: G\n    nodes: $data.roster.nodes\n    edges: $data.roster.edges\n    types:\n      paper: { tone: blue }\n")).toContain("\"paper\" needs \"label\"");
    expect(fault("  - widget: Graph\n    label: G\n    nodes: $data.roster.nodes\n    edges: $data.roster.edges\n    types:\n      \"a b\": { label: X }\n")).toContain("a name in \"types\" is letters, digits, . - and _, not \"a b\"");
    // lists inside rows, written out: each row's own list held to its type
    expect(() => reads("  - widget: BinBars\n    label: B\n    names: [slots]\n    bins:\n      - { t: Jan, v: [1, 2] }\n")).not.toThrow();
    expect(fault("  - widget: BinBars\n    label: B\n    names: [slots]\n    bins:\n      - { t: Jan, v: [many] }\n")).toContain("is a number, not \"many\"");
    expect(fault("  - widget: BinBars\n    label: B\n    names: [slots]\n    bins:\n      - { t: Jan }\n")).toContain("needs \"v\"");
    // what a page file cannot say of a widget is refused by name
    expect(fault(MAP("    className: x\n"))).toContain("\"className\" is not a prop of GeoMap");
    expect(fault("  - widget: BinBars\n    label: B\n    names: [slots]\n    bins: $data.roster.bins\n    fmt: x\n")).toContain("\"fmt\" is not a prop of BinBars");
  });
  test("an event that carries a record: one field of it is read", () => {
    expect(() => reads(MAP("    on:\n      pick: { set: { picked: $event.id } }\n"))).not.toThrow();
    expect(fault(MAP("    on:\n      pick: { set: { picked: $event } }\n"))).toContain("this event carries a record: one field of it is read (\"$event.id\")");
    expect(fault(MAP("    on:\n      pick: { set: { picked: $event.a.b } }\n"))).toContain("one field of it is read");
    // an event that carries words is still read whole
    expect(fault("  - widget: Filter\n    label: F\n    value: $state.picked\n    on:\n      change: { set: { picked: $event.id } }\n")).toContain("\"$event\" is read whole");
  });
  test("each building one list: `as` makes each item a row of the widget's, held to the row's fields", () => {
    const ok = "    points: { each: $data.roster.slots, as: { id: $item.slot_id, lon: $item.lon, lat: $item.lat, label: $item.name } }\n";
    expect(() => reads(MAP(ok))).not.toThrow();
    expect(fault(MAP(ok.replace("label: $item.name", "name: $item.name")))).toContain("\"name\" is not a field of a row of \"points\". A row has id, lon, lat, label, sub, href, tone, r");
    expect(fault(MAP(ok.replace(", label: $item.name", "")))).toContain("a row of \"points\" needs \"label\"");
    expect(fault(MAP(ok.replace("lat: $item.lat", "lat: north")))).toContain("\"lat\" is a number, not \"north\"");
    expect(fault(MAP(ok.replace("label: $item.name", "label: $item.name, tone: crimson")))).toContain("\"tone\" is one of blue, ochre, teal, deep, grey, not \"crimson\"");
    expect(fault(MAP("    points: { each: $data.roster.slots, as: [id] }\n"))).toContain("\"as\" is a map of the row's fields, each with its value from the item: { id: $item.id, lon: $item.lon }");
    expect(fault("  - widget: BinBars\n    label: B\n    bins: $data.roster.bins\n    names: { each: $data.roster.names, as: { t: $item.t } }\n")).toContain("\"as\" makes each item a row of fields, and \"names\" is a list of words: its items are not rows");
    expect(fault(MAP("    points: { each: $data.roster.slots, of: x }\n"))).toContain("\"of\" is not part of a list prop's each. It has each, where, sort, limit, thin, as and entries");   // entries, thin
    // outside the each there is no item to read
    expect(fault(MAP("    points: { each: $data.roster.slots, as: { id: $item.id, lon: 1, lat: 2, label: x } }\n    zoom: $item.z\n"))).toContain("\"$item\" is an item of a list");
  });
  test("rows shaped for a widget: one without its place is left out, a missing reading stays missing, lists inside rows are made too", () => {
    const POINT = { id: "text", lon: "number!", lat: "number!", label: "text", r: "number?" } as const;
    const rows = R.records([{ id: "a", lon: -119.8, lat: 39.5, label: "Reno" }, { id: "b", lon: null, lat: 39.5, label: "no lon" }, { id: "c", lon: "x", lat: 1, label: "not a number" }, { id: "d", lat: 1, label: "no lon at all" },
      { id: "e", lon: 0, lat: 0, label: "null island is a place" }, { id: "f", lon: "12.5", lat: "-3", label: "numbers as words", r: "4" }, { id: "g", lon: "", lat: 2, label: "empty" }, null, "words"], POINT);
    expect(rows).toEqual([{ id: "a", lon: -119.8, lat: 39.5, label: "Reno" }, { id: "e", lon: 0, lat: 0, label: "null island is a place" }, { id: "f", lon: 12.5, lat: -3, label: "numbers as words", r: 4 }]);
    // a reading that is missing is a gap, not a 0; a list inside a row is made item by item, and a row inside it that is no row is left out
    const SERIES = { name: "text", points: { list: { record: { x: "moment", y: "number~", label: "text?" } } }, axis: "text?" } as const;
    expect(R.records([{ name: "Wind", points: [{ x: "2005-08-28T18:00:00Z", y: 150 }, { x: 5, y: null }, { x: "t", y: "n/a", label: "L" }, "junk", null] }, { name: "none" }], SERIES)).toEqual([
      { name: "Wind", points: [{ x: "2005-08-28T18:00:00Z", y: 150 }, { x: 5, y: null }, { x: "t", y: null, label: "L" }] }, { name: "none", points: [] }]);
    // a day with no reading at all keeps its null (the chart draws nothing for it); its numbers are numbers
    const DAY = { t: "text", v: { list: "number", n: true } } as const;
    expect(R.records([{ t: 1945, v: [1, "2", null] }, { t: "1946", v: null }], DAY)).toEqual([{ t: "1945", v: [1, 2, 0] }, { t: "1946", v: null }]);
    // a fix on a track without its place is left out of the track; the track stays
    const LINE = { id: "text", label: "text", fixes: { list: { record: { lon: "number!", lat: "number!", v: "number?" } } } } as const;
    expect(R.records([{ id: "k", label: "Katrina", fixes: [{ lon: -84, lat: 29, v: 150 }, { lon: null, lat: 30 }, { lon: -85, lat: 30 }] }], LINE)).toEqual([{ id: "k", label: "Katrina", fixes: [{ lon: -84, lat: 29, v: 150 }, { lon: -85, lat: 30 }] }]);
  });
  test("what `as` makes rows of: the items that are rows, and nothing else", () => {
    // a row that is a list is a row too (its fields are read by their place); until then it was left out
    expect(R.rowsOf([{ id: "a" }, "a word", 7, null, undefined, [1, 2], { id: "b" }, true])).toEqual([{ id: "a" }, [1, 2], { id: "b" }]);
  });
  test("two numbers, a number or words, and a map keyed by name, from data", () => {
    expect(R.numberPair([-119.8, 39.5])).toEqual([-119.8, 39.5]);
    expect(R.numberPair(["-119.8", "39.5"])).toEqual([-119.8, 39.5]);
    for (const no of [[1], [1, 2, 3], ["a", 2], null, "1,2", [1, null]]) expect(R.numberPair(no)).toBeUndefined();
    expect([R.value(7), R.value("2026-11-24"), R.value(null), R.value(NaN), R.value(true)]).toEqual([7, "2026-11-24", "", "NaN", "true"]);
    const TYPE = { record: { label: "text", tone: "text?" } } as const;
    expect(R.mapOf({ paper: { label: "Paper", tone: "blue" }, finding: { label: "Finding" }, junk: "x", none: null }, TYPE)).toEqual({ paper: { label: "Paper", tone: "blue" }, finding: { label: "Finding" } });
    expect(R.mapOf(JSON.parse(`{"__proto__": {"label": "x"}, "constructor": {"label": "y"}, "ok": {"label": "z"}}`), TYPE)).toEqual({ ok: { label: "z" } });
    for (const no of [null, "x", [1, 2], 5]) expect(R.mapOf(no, TYPE)).toEqual({});
  });
});

group("item 3: an answer of the wrong shape, or an empty list where rows were read, is said and never a blank page", () => {
  test("an answer held to what the page reads it as: a list, a list at a pointer, a map", () => {
    expect(fits([{ a: 1 }], undefined, { list: "" })).toBe("ok");
    expect(fits([], undefined, { list: "" })).toBe("empty");
    for (const no of [{ detail: "not found" }, null, "words", 7, { rows: [1] }]) expect(fits(no, undefined, { list: "" })).toBe("list");
    // a paged source's rows, at their pointer in the answer
    expect(fits({ total: 2, slots: [{}, {}] }, undefined, { list: "/slots" })).toBe("ok");
    expect(fits({ total: 0, slots: [] }, undefined, { list: "/slots" })).toBe("empty");
    for (const no of [{ total: 2 }, { slots: null }, { slots: { a: 1 } }, { detail: "no dex kind" }, []]) expect(fits(no, undefined, { list: "/slots" })).toBe("list");
    // after the source's own pointer
    expect(fits({ kinds: [1, 2] }, "/kinds", { list: "" })).toBe("ok");
    expect(fits({ kinds: "x" }, "/kinds", { list: "" })).toBe("list");
    // a source read by its fields is a map: a list, a word or nothing is not
    expect(fits({ n: 1 }, undefined, { map: true })).toBe("ok");
    for (const no of [[{ n: 1 }], "words", null, 7]) expect(fits(no, undefined, { map: true })).toBe("map");
    // a source the page reads neither way is held to neither
    for (const any of [[], {}, null, "x"]) expect(fits(any, undefined, {})).toBe("ok");
  });
  test("the compiler says what each source is read as, and where the kit's line must speak for an empty list", () => {
    const page = (data: string, layout: string) => `page:\n  path: /p\n  title: T\n  description: D\ndata:\n${data}state:\n  page: { type: number, default: 1 }\nlayout:\n${layout}`;
    const src = (data: string, layout: string) => readFileSync(join(app({ p: page(data, layout) }), "src/gen/pages/P.tsx"), "utf8");
    const KINDS = "  kinds: { api: /api/v1/kinds, label: the kinds }\n";
    // read whole by an each with no words of its own for none: a list, and the kit's line says an empty one
    const bare = src(KINDS, "  - each: $data.kinds\n    do:\n      - prose: \"{$item.kind}\"\n");
    expect(bare).toContain(`A.useApi(A.apiAddress(["/api/v1/kinds"]), { list: "" });`);
    expect(bare).toMatch(/<ApiLine read=\{api_kinds\} what=\{R\.words\([^)]*\)\} empty \/>/);
    // an each that has its own words for none, and a table, which always has: a list, and the line stays quiet
    const own = src(KINDS, "  - each: $data.kinds\n    empty: No kinds yet.\n    do:\n      - prose: \"{$item.kind}\"\n  - widget: Table\n    rows: $data.kinds\n    key: kind\n    cols:\n      - { head: Kind, field: kind }\n");
    expect(own).toContain(`{ list: "" });`);
    expect(own).not.toMatch(/<ApiLine [^>]* empty \/>/);
    // one block with its own words and one without: the line speaks
    expect(src(KINDS, "  - each: $data.kinds\n    empty: None.\n    do:\n      - prose: x\n  - widget: HBars\n    label: L\n    rows: $data.kinds\n")).toMatch(/<ApiLine [^>]* empty \/>/);
    // read by its fields: a map
    const fields = src("  about: { api: /api/v1/about, pointer: /summary }\n", "  - prose: \"{$data.about.n|number}\"\n");
    expect(fields).toContain(`{ at: "/summary", map: true });`);
    expect(fields).not.toMatch(/ empty \/>/);
    // read both ways (whole as a list, and by a field): held to neither
    expect(src(KINDS, "  - each: $data.kinds\n    do:\n      - prose: \"{$data.kinds.note}\"\n")).toContain(`A.useApi(A.apiAddress(["/api/v1/kinds"]));`);
    // a paged source: its rows a list at their pointer; the table has its own words for none
    const paged = src("  roster:\n    api: /api/v1/roster\n    paged: { page: $state.page }\n    rows: /slots\n", "  - widget: Table\n    rows: $data.roster\n    key: id\n    cols:\n      - { head: Name, field: name }\n");
    expect(paged).toContain(`{ list: "/slots" });`);
    expect(paged).not.toMatch(/ empty \/>/);
  });
});
