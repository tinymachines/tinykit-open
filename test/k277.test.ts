// K277, what needs no browser.
//
//   1. a sample's declared reads: a read that rests on the page's data is declared as each form it may take (`may`),
//      and the check's data step allows those; declared with its default order whatever the data said, the check
//      failed for every kind that does not sort by it;
//   2. a source that is the first of several that says something: a slot's name, the first of its keys, or its kind
//      and when it was;
//   3. the rows of a list by the names of their places (a track beside its track_columns), and first() in an
//      expression (lat in one kind, latitude in another);
//   4. the tab in the page's own form, and words with a value missing not said (a kind with no name left an empty h1).
//
// holds each in a browser, and runs the data step itself on a build with samples.
import { afterAll, describe as group, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { declProblems, judge, mayRead } from "../bin/pagedata";
import { readForms } from "../bin/pagelang/emit";
import { parseExpr } from "../bin/pagelang/expr";
import { PageFault } from "../bin/pagelang/fault";
import { writeGen } from "../bin/pagelang/gen";
import { readPage } from "../bin/pagelang/read";
import { declaredPages, samplesOf } from "../bin/pagepaths";
import { defineApp } from "../src/app";
import * as R from "../src/lib/pagerun";
import { describe, sayHead } from "../src/lib/seo";
import type { ApiSource, FirstSource, FromSource } from "../src/types/page";

const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
const page = (head: string, data: string, layout = "  - prose: \"{$data.kind.display_name}\"\n") => `page:\n  path: /dex/:kind\n  title: "The {$param.kind} roster"\n  description: D\n${head}data:\n  kinds: { api: /api/v1/dex/kinds, label: the kinds }\n  kind: { from: $data.kinds, where: $item.kind == $param.kind }\n${data}state:\n  page: { type: number, default: 1 }\n  sort: { type: text, default: "-start_utc" }\n  q: { type: text }\nlayout:\n${layout}`;
const reads = (head: string, data: string, layout?: string) => readPage(page(head, data, layout), "src/pages/roster.page.yaml", "roster");
const fault = (head: string, data: string, layout?: string): string => { try { reads(head, data, layout); } catch (e) { if (e instanceof PageFault) return e.what; throw e; } return "no fault: it read"; };
function app(text: string): { src: string; table: string } {
  const dir = mkdtempSync(join(tmpdir(), "kit-k277-")); temps.push(dir);
  mkdirSync(join(dir, "src/pages"), { recursive: true });
  writeFileSync(join(dir, "src/pages/roster.page.yaml"), text);
  writeGen(dir);
  return { src: readFileSync(join(dir, "src/gen/pages/Roster.tsx"), "utf8"), table: readFileSync(join(dir, "src/gen/pages.ts"), "utf8") };
}
const ROSTER = (more = "") => `  roster:\n    api: "/api/v1/dex/{$param.kind}"\n${more}    paged: { per: 50, page: $state.page, sort: $state.sort, order: desc, sortable: $data.kind.sortable }\n    rows: /slots\n`;
const TABLE = "  - widget: Table\n    rows: $data.roster\n    key: slot_id\n    cols:\n      - { head: Slot, field: name }\n";

group("item 1: what a page declares it asks, where that rests on its data", () => {
  test("each form a read may take: with the order and without; a condition; a value from data as *", () => {
    const p = reads("  samples: [/dex/eq, /dex/regulated_facility]\n", `${ROSTER()}  pins: { api: "/api/v1/dex/{$param.kind}/pins", when: $data.kind.n_located >= 25 }\n  family: { api: "/api/v1/families/{$data.kind.family}", query: { since: $data.kind.first_year, lang: en } }\n  about: { api: "/api/v1/dex/{$param.kind}/about", query: { q: $state.q } }\n`, TABLE);
    const at = (n: string, params?: Record<string, string>) => readForms(p, p.data[n] as ApiSource, params);
    // the kinds: one address, known when the page is compiled
    expect(at("kinds", { kind: "eq" })).toEqual({ reads: ["/api/v1/dex/kinds"], may: [] });
    // the roster sends its order only where the kind's data says the key sorts: both forms, and neither is held to
    expect(at("roster", { kind: "regulated_facility" })).toEqual({ reads: [], may: ["/api/v1/dex/regulated_facility?limit=50&offset=0&sort=start_utc&desc=true", "/api/v1/dex/regulated_facility?limit=50&offset=0"] });
    expect(at("pins", { kind: "eq" })).toEqual({ reads: [], may: ["/api/v1/dex/eq/pins"] });
    expect(at("family", { kind: "eq" })).toEqual({ reads: [], may: ["/api/v1/families/*?since=*&lang=en"] });
    // a state at its default (empty, so not sent) and a parameter at the sample's value are known, as before
    expect(at("about", { kind: "eq" })).toEqual({ reads: ["/api/v1/dex/eq/about"], may: [] });
    // no address given for the parameter: nothing can be said of a read that carries it
    expect(at("roster")).toEqual({ reads: [], may: [] });
    expect(at("family")).toEqual({ reads: [], may: ["/api/v1/families/*?since=*&lang=en"] });
  });
  test("the page table says them: `may` beside `reads`, for each sample address", () => {
    const { table } = app(page("  samples: [/dex/eq, /dex/regulated_facility]\n", ROSTER(), TABLE));
    expect(table).toContain(`samples: [{"path":"/dex/eq","reads":["/api/v1/dex/kinds"],"may":["/api/v1/dex/eq?desc=true&limit=50&offset=0&sort=start_utc","/api/v1/dex/eq?limit=50&offset=0"]},{"path":"/dex/regulated_facility","reads":["/api/v1/dex/kinds"],"may":["/api/v1/dex/regulated_facility?desc=true&limit=50&offset=0&sort=start_utc","/api/v1/dex/regulated_facility?limit=50&offset=0"]}]`);
    // a roster that sorts by what the page file says alone is declared as it always was: one address, held to
    const fixed = app(page("  samples: [/dex/eq]\n", "  roster:\n    api: \"/api/v1/dex/{$param.kind}\"\n    paged: { per: 50, page: $state.page, sort: $state.sort, order: desc }\n    rows: /slots\n", TABLE)).table;
    expect(fixed).toContain(`samples: [{"path":"/dex/eq","reads":["/api/v1/dex/eq?desc=true&limit=50&offset=0&sort=start_utc"]}] },`);
    // a page with no parameter says its own
    const dir = mkdtempSync(join(tmpdir(), "kit-k277-")); temps.push(dir);
    mkdirSync(join(dir, "src/pages"), { recursive: true });
    writeFileSync(join(dir, "src/pages/home.page.yaml"), "page:\n  path: /families\n  title: T\n  description: D\ndata:\n  kinds: { api: /api/v1/dex/kinds }\n  first: { api: \"/api/v1/families/{$data.kinds.0.family}\" }\nlayout:\n  - prose: \"{$data.first.note}\"\n");
    writeGen(dir);
    expect(readFileSync(join(dir, "src/gen/pages.ts"), "utf8")).toContain(`reads: ["/api/v1/dex/kinds"], may: ["/api/v1/families/*"]`);
  });
  test("the data step: a read the page may make is not undeclared, and none is held to be made", () => {
    const may = ["/api/v1/dex/rf?desc=true&limit=50&offset=0&sort=start_utc", "/api/v1/dex/rf?limit=50&offset=0", "/api/v1/families/*?lang=en&since=*"];
    // the kind does not sort by the default key: the page sends no order, which is one of the forms
    expect(judge(["/api/v1/dex/kinds"], ["/api/v1/dex/kinds", "/api/v1/dex/rf?limit=50&offset=0"], may)).toEqual({ undeclared: [], unasked: [] });
    expect(judge(["/api/v1/dex/kinds"], ["/api/v1/dex/kinds", "/api/v1/dex/rf?desc=true&limit=50&offset=0&sort=start_utc", "/api/v1/families/seismic?lang=en&since=1990"], may)).toEqual({ undeclared: [], unasked: [] });
    // nothing it may ask is asked (a kind held back): still nothing wrong
    expect(judge(["/api/v1/dex/kinds"], ["/api/v1/dex/kinds"], may)).toEqual({ undeclared: [], unasked: [] });
    // and without `may`, as: the read is not declared
    expect(judge(["/api/v1/dex/kinds", "/api/v1/dex/rf?desc=true&limit=50&offset=0&sort=start_utc"], ["/api/v1/dex/kinds", "/api/v1/dex/rf?limit=50&offset=0"])).toEqual({ undeclared: ["/api/v1/dex/rf?limit=50&offset=0"], unasked: ["/api/v1/dex/rf?desc=true&limit=50&offset=0&sort=start_utc"] });
    // a read that is none of the forms is still caught, and a read the page is held to is still held
    expect(judge(["/api/v1/dex/kinds"], ["/api/v1/dex/rf?limit=500&offset=0", "/api/v1/dex/other?limit=50&offset=0"], may)).toEqual({ undeclared: ["/api/v1/dex/other?limit=50&offset=0", "/api/v1/dex/rf?limit=500&offset=0"], unasked: ["/api/v1/dex/kinds"] });
  });
  test("what * stands for: one part of the path, one value of the query, and nothing more", () => {
    expect(mayRead("/api/v1/families/*", "/api/v1/families/seismic")).toBe(true);
    expect(mayRead("/api/v1/families/*", "/api/v1/families/a%2Fb")).toBe(true);          // one encoded part
    expect(mayRead("/api/v1/families/*", "/api/v1/families/a/b")).toBe(false);            // not two
    expect(mayRead("/api/v1/families/*", "/api/v1/families/")).toBe(false);
    expect(mayRead("/api/v1/families/*", "/api/v1/families")).toBe(false);
    expect(mayRead("/api/v1/families/*", "/api/v1/other/seismic")).toBe(false);
    expect(mayRead("/api/v1/families/*", "/api/v1/families/seismic?x=1")).toBe(false);    // a key the declaration lacks
    expect(mayRead("/api/v1/x?since=*&lang=en", "/api/v1/x?lang=en&since=1990")).toBe(true);
    expect(mayRead("/api/v1/x?since=*&lang=en", "/api/v1/x?lang=en")).toBe(true);          // an empty value is not sent
    expect(mayRead("/api/v1/x?since=*&lang=en", "/api/v1/x?since=1990")).toBe(false);      // a key it says is missing
    expect(mayRead("/api/v1/x?since=*&lang=en", "/api/v1/x?lang=es&since=1990")).toBe(false);
    expect(mayRead("/api/v1/x", "/api/v1/x")).toBe(true);
    expect(mayRead("/api/v1/x", "POST /api/v1/x")).toBe(false);                          // only a GET
    // what may be listed
    expect(declProblems([{ path: "/a", may: ["/api/v1/x/*", "/api/v1/x?sort=name"] }])).toEqual([]);
    expect(declProblems([{ path: "/a", may: "/api/v1/x" }])).toEqual(["/a: may is a list of addresses the page may ask for"]);
    expect(declProblems([{ path: "/a", may: ["https://other.example/x", "/api/v1/auth/me", "POST /api/v1/x"] }]).length).toBe(3);
  });
  test("the page table as the data step is given it: each page, then each sample with its reads and what it may read", () => {
    const pages = [{ path: "/", reads: ["/data/a.json"] }, { path: "/dex/:kind", samples: [{ path: "/dex/eq", reads: ["/api/v1/dex/kinds"], may: ["/api/v1/dex/eq?limit=50&offset=0"] }, "/dex/tor"] }, { title: "no path" }];
    expect(declaredPages(pages)).toEqual([pages[0], pages[1], { path: "/dex/eq", reads: ["/api/v1/dex/kinds"], may: ["/api/v1/dex/eq?limit=50&offset=0"] }, { path: "/dex/tor", reads: undefined }] as never);
    expect(declaredPages(undefined)).toEqual([]);
    expect(samplesOf({ path: "/dex/:kind", samples: [{ path: "/dex/eq" }] })).toEqual([{ path: "/dex/eq", reads: undefined }]);
    // bin/kit.ts gives the data step exactly this
    expect(readFileSync(join(import.meta.dir, "../bin/kit.ts"), "utf8")).toContain("const pages = declaredPages(app!.pages) as Declared[];");
  });
});

const NAME = "  slot: { api: \"/api/v1/dex/{$param.kind}/s1\" }\n  started: { first: [$data.slot.summary.start_utc, $data.slot.dossier.origin_utc] }\n  name:\n    first:\n      - { keys: [name, title, site_id], of: [$data.slot.summary, $data.slot.dossier] }\n      - \"{$data.kind.display_name}, {$data.started|date}\"\n      - \"{$data.kind.display_name} {$param.kind}\"\n      - A slot\n    not: [UNNAMED, $param.kind]\n";
group("item 2: the first of several that says something", () => {
  test("what a page file may say of it", () => {
    const d = reads("", NAME, "  - prose: \"{$data.name}\"\n").data.name as FirstSource;
    expect(d.entries.length).toBe(4);
    expect(d.entries[0]).toMatchObject({ keys: ["name", "title", "site_id"], of: [{ op: "path", root: "data", path: ["slot", "summary"] }, { op: "path", root: "data", path: ["slot", "dossier"] }] });
    expect(d.not).toEqual([{ op: "lit", value: "UNNAMED" }, { op: "path", root: "param", path: ["kind"] }]);
    const one = (s: string) => fault("", `  slot: { api: /api/v1/s }\n  name: ${s}\n`, "  - prose: \"{$data.name}\"\n");
    expect(one("{ first: [] }")).toContain("\"first\" is a list of what to try, in order. a source that is the first of several: { first: [");
    expect(one("{ first: $data.slot.name }")).toContain("\"first\" is a list of what to try, in order");
    expect(one("{ first: [[a]] }")).toContain("an entry is a value ($data.slot.name), words with values");
    expect(one("{ first: [{ keys: [name] }] }")).toContain("\"of\" is the record the keys are read from");
    expect(one("{ first: [{ keys: [a.b], of: $data.slot }] }")).toContain("\"keys\" is a field's name or a list of them");
    expect(one("{ first: [{ keys: constructor, of: $data.slot }] }")).toContain("\"keys\" is a field's name or a list of them");
    expect(one("{ first: [{ keys: name, of: $data.slot, or: x }] }")).toContain("\"or\" is not something an entry of keys has");
    expect(one("{ first: [$data.nope.name] }")).toContain("\"$data.nope\" names no source of this page");
    expect(one("{ first: [$data.slot.name], not: UNNAMED }")).toContain("\"not\" is a list of values that are no name");
    expect(one("{ first: [$data.slot.name], else: x }")).toContain("\"else\" is not something a source that is the first of several has");
    expect(one("{ first: [$data.name] }")).toContain("a source cannot be made from itself ($data.name)");
    expect(one("{ first: [\"{$data.name} again\"] }")).toContain("a source cannot be made from itself ($data.name)");
    // it reads the sources above it, so no two can rest on each other
    expect(fault("", "  slot: { api: /api/v1/s }\n  a: { first: [$data.b] }\n  b: { first: [$data.slot.name] }\n", "  - prose: \"{$data.a}\"\n")).toContain("\"a\" reads \"b\", which is written below it: a source that is the first of several reads the sources above it");
    expect(fault("", "  slot: { api: /api/v1/s }\n  b: { first: [$data.slot.name] }\n  a: { first: [$data.b] }\n", "  - prose: \"{$data.a}\"\n")).toBe("no fault: it read");
    // one made from another's data picks from a source that is read
    expect(fault("", "  slot: { api: /api/v1/s }\n  b: { first: [$data.slot.name] }\n  c: { from: $data.b, key: x }\n", "  - prose: \"{$data.c}\"\n")).toContain("\"from\" names a source that is read (static or api)");
    // a read may not rest on one that itself waits, through a name either
    expect(fault("", `  slot: { api: /api/v1/s, when: $data.kind }\n  b: { first: [$data.slot.name] }\n  more: { api: /api/v1/more, when: $data.b }\n`, "  - prose: \"{$data.more.x}\"\n")).toContain("\"when\" reads \"slot\", which itself waits on another source");
  });
  test("what the compiler writes: each entry in order, words only where every value in them is there", () => {
    const { src } = app(page("", NAME, "  - prose: \"{$data.name}\"\n"));
    const lines = src.split("\n").map((l) => l.trim());
    const at = (s: string) => lines.findIndex((l) => l.startsWith(s));
    expect(lines[at("DATA.started =")]).toBe(`DATA.started = R.firstSaid([() => (R.allSaid([R.get(DATA.slot, ["summary","start_utc"])]) ? [R.text(R.get(DATA.slot, ["summary","start_utc"]))] : []), () => (R.allSaid([R.get(DATA.slot, ["dossier","origin_utc"])]) ? [R.text(R.get(DATA.slot, ["dossier","origin_utc"]))] : [])]);`);
    expect(lines[at("DATA.name =")]!.replace(/"pg\.roster\.[0-9a-f]+"/g, '"KEY"')).toBe(`DATA.name = R.firstSaid([() => R.keyed([R.get(DATA.slot, ["summary"]), R.get(DATA.slot, ["dossier"])], ["name","title","site_id"]), () => (R.allSaid([R.get(DATA.kind, ["display_name"]), DATA.started]) ? [[R.text(R.get(DATA.kind, ["display_name"])), ", ", R.fmt.date(DATA.started)].join("")] : []), () => (R.allSaid([R.get(DATA.kind, ["display_name"]), R.text(params["kind"])]) ? [[R.text(R.get(DATA.kind, ["display_name"])), " ", R.text(params["kind"])].join("")] : []), () => [R.words("KEY", "A slot")]], ["UNNAMED", R.text(params["kind"])]);`);
    // made once what it reads is here: the reads, then what is made from them, a name after what it reads
    expect(at("DATA.slot = api_slot.data;")).toBeLessThan(at("DATA.started ="));
    expect(at("DATA.started =")).toBeLessThan(at("DATA.name ="));
    // and a block that shows it waits for every read it rests on
    expect(src).toContain("{api_kinds.has && api_slot.has ? (");
  });
  test("at run time: the first that is words or a number, trimmed, and none of `not`", () => {
    const summary = { name: " UNNAMED ", title: "s1", site_id: 110020 }, dossier = { name: "Denali Fault", title: null };
    const keys = () => R.keyed([summary, dossier], ["name", "title", "site_id"]);
    expect(keys()).toEqual([" UNNAMED ", "s1", 110020, "Denali Fault", null, undefined]);
    expect(R.firstSaid([keys], ["UNNAMED", "s1"])).toBe(110020);                 // a record at a time: the summary's keys first
    expect(R.firstSaid([keys], ["UNNAMED", "s1", 110020])).toBe("Denali Fault");
    expect(R.firstSaid([keys])).toBe("UNNAMED");
    expect(R.firstSaid([() => ["", "  ", null, undefined, {}, [], true], () => ["  the kind, 3 Nov 2002 "]])).toBe("the kind, 3 Nov 2002");
    expect(R.firstSaid([() => [], () => [null]], ["x"])).toBeNull();
    expect(R.firstSaid([() => ["x"]], ["x", "", null])).toBeNull();
    expect(R.keyed([null, "words", { __proto__: { name: "inherited" } }], ["name", "constructor"])).toEqual([undefined, undefined, undefined, undefined, undefined, undefined]);
    // what says something
    expect([0, false, "a", [0], { a: undefined }].every(R.said)).toBe(true);
    expect([null, undefined, "", "  ", [], {}].some(R.said)).toBe(false);
    expect(R.allSaid(["a", 0])).toBe(true);
    expect(R.allSaid(["a", ""])).toBe(false);
    expect(R.allSaid([])).toBe(true);
  });
});

group("item 3: a list's rows by the names of their places, and first() in an expression", () => {
  test("columns: beside from, alone", () => {
    const d = reads("", "  slot: { api: /api/v1/s }\n  track: { from: $data.slot.dossier.track, columns: $data.slot.dossier.track_columns }\n", "  - prose: \"{count($data.track)}\"\n").data.track as FromSource;
    expect(d).toMatchObject({ kind: "from", of: { op: "path", root: "data", path: ["slot", "dossier", "track"] }, columns: { op: "path", root: "data", path: ["slot", "dossier", "track_columns"] } });
    expect(fault("", "  slot: { api: /api/v1/s }\n  track: { from: $data.slot.track, columns: $data.slot.cols, where: $item.lat > 0 }\n")).toContain("\"columns\" goes alone: it names the places of rows that are lists");
    expect(fault("", "  slot: { api: /api/v1/s }\n  track: { from: $data.slot.track, columns: $data.nope }\n")).toContain("\"$data.nope\" names no source of this page");
    const { src } = app(page("", "  slot: { api: /api/v1/s }\n  track: { from: $data.slot.dossier.track, columns: $data.slot.dossier.track_columns }\n",
      "  - widget: GeoMap\n    label: Track\n    fit: true\n    many: { each: $data.track, as: { id: $item.time, lon: \"{first($item.lon, $item.longitude)}\", lat: \"{first($item.lat, $item.latitude)}\", label: $item.time } }\n"));
    expect(src).toContain(`DATA.track = R.namedRows(R.get(DATA.slot, ["dossier","track"]), R.get(DATA.slot, ["dossier","track_columns"]));`);
    expect(src).toContain(`lon: R.first(R.get(item, ["lon"]), R.get(item, ["longitude"])), lat: R.first(R.get(item, ["lat"]), R.get(item, ["latitude"]))`);
    expect(src).toContain("{api_slot.has ? (");
    // the names may come from another source than the rows: what shows them waits for both
    const two = app(page("", "  slot: { api: /api/v1/s }\n  shape: { api: /api/v1/shape }\n  track: { from: $data.slot.track, columns: $data.shape.track_columns }\n", "  - prose: \"{count($data.track)}\"\n")).src;
    expect(two).toContain(`DATA.track = R.namedRows(R.get(DATA.slot, ["track"]), R.get(DATA.shape, ["track_columns"]));`);
    expect(two).toContain("{api_shape.has && api_slot.has ? (");
  });
  test("rows as records: records as they are, lists by their names, and never by position", () => {
    const recs = [{ lat: 1, lon: 2 }, { lat: 3, lon: 4 }];
    expect(R.namedRows(recs, ["x", "y"])).toBe(recs);                                      // already named: the column list is not theirs
    expect(R.namedRows(recs, undefined)).toBe(recs);
    expect(R.namedRows([[61.5, -150, "a"], [62, -151]], ["latitude", "longitude", "time"])).toEqual([{ latitude: 61.5, longitude: -150, time: "a" }, { latitude: 62, longitude: -151, time: undefined }]);
    expect(R.namedRows([[1, 2], [3, 4]], undefined)).toEqual([]);                        // no names: no rows
    expect(R.namedRows([[1, 2], [3, 4]], [])).toEqual([]);
    expect(R.namedRows([[1, 2], [3, 4]], ["lat", 7])).toEqual([]);
    expect(R.namedRows([[1, 2]], ["lat", "constructor"])).toEqual([]);                   // a name every object has is no column
    expect(R.namedRows([[1, 2], { lat: 3 }], ["lat", "lon"])).toEqual([]);               // some of each: not a list of rows
    expect(R.namedRows("words", ["a"])).toEqual([]);
    expect(R.namedRows(null, ["a"])).toEqual([]);
    expect(R.namedRows([], ["a"])).toEqual([]);
  });
  test("first(a, b, ...): the first of them that says something", () => {
    expect(parseExpr("first($item.lat, $item.latitude)")).toEqual({ op: "first", items: [{ op: "path", root: "item", path: ["lat"] }, { op: "path", root: "item", path: ["latitude"] }] });
    expect(parseExpr("first($item.a, 0) + 1 > 2")).toMatchObject({ op: ">", a: { op: "+", a: { op: "first" } } });
    expect(parseExpr("first($item.a)")).toMatchObject({ op: "first", items: [{ op: "path" }] });
    for (const no of ["first()", "first", "first($item.a,)", "first $item.a"]) expect(() => parseExpr(no)).toThrow();
    expect(fault("", "", "  - when: first($data.nope.a, 1)\n    do:\n      - prose: x\n")).toContain("\"$data.nope\" names no source of this page");
    expect(R.first(undefined, "", 0, 5)).toBe(0);                                         // a 0 says something
    expect(R.first(null, "  ", [], {}, "x")).toBe("x");
    expect(R.first(null, undefined)).toBeNull();
    expect(R.first()).toBeNull();
    // as a condition it is a yes or a no
    expect(app(page("", "", "  - when: first($data.kind.a, $data.kind.b)\n    do:\n      - prose: x\n")).src).toContain(`R.truthy(R.first(R.get(DATA.kind, ["a"]), R.get(DATA.kind, ["b"])))`);
  });
});

group("item 4: the tab in the page's own form, and words with a value missing", () => {
  test("head.tab, and what the compiler writes for a head", () => {
    const head = "  head:\n    title: \"{$data.kind.display_name}\"\n    tab: \"{$data.kind.display_name} - {$data.kind.family} - Tremor\"\n    description: \"Every {$data.kind.display_name} slot.\"\n  lede: \"{$data.kind.holds} for {$data.kind.display_name}\"\n";
    expect(reads(head, "").page.said?.tab).toMatchObject({ kind: "text" });
    expect(() => reads("  head: { tab: \"Slots - Site\" }\n", "")).not.toThrow();              // alone
    expect(fault("  head: { tab: \"{$data.nope.x} - Site\" }\n", "")).toContain("\"$data.nope\" names no source of this page");
    const { src } = app(page(head, ""));
    const says = src.split("\n").map((l) => l.trim()).find((l) => l.startsWith("R.usePageHead("))!.replace(/"pg\.roster\.[0-9a-f]+"/g, '"KEY"');
    // a value alone that is empty is no name already; words around a value are said whole or not at all
    expect(says).toBe(`R.usePageHead(ready ? { name: R.text(R.get(DATA.kind, ["display_name"])), description: R.allSaid([R.get(DATA.kind, ["display_name"])]) ? R.words("KEY", "Every {0} slot.", { 0: R.text(R.get(DATA.kind, ["display_name"])) }) : "", tab: R.allSaid([R.get(DATA.kind, ["display_name"]), R.get(DATA.kind, ["family"])]) ? R.words("KEY", "{0} - {1} - Tremor", { 0: R.text(R.get(DATA.kind, ["display_name"])), 1: R.text(R.get(DATA.kind, ["family"])) }) : "" } : null);`);
    // the h1 and the line under it: the page's own words where the data has no value for them
    expect(src).toContain(`<h1>{ready && R.allSaid([R.get(DATA.kind, ["display_name"])]) ? R.text(R.get(DATA.kind, ["display_name"])) : R.words("app.pages./dex/:kind.title", "The {kind} roster", { kind: R.text(params["kind"]) })}</h1>`);
    expect(src).toContain(`<p className="lede">{ready && R.allSaid([R.get(DATA.kind, ["holds"]), R.get(DATA.kind, ["display_name"])]) ? R.words(`);
    // a tab that is words alone is said as it is
    expect(app(page("  head: { tab: \"Slots - Site\" }\n", "")).src.replace(/"pg\.roster\.[0-9a-f]+"/g, '"KEY"')).toContain(`R.usePageHead(ready ? { tab: R.words("KEY", "Slots - Site") } : null);`);
  });
  test("the head it makes: the tab as the page says it, the name still the page's name", () => {
    defineApp({ name: "k277", title: "K277", tagline: "t", site: "https://k277.invalid", logo: "/logo.svg", doors: [], pages: [{ path: "/", title: "Home", description: "Home.", index: true, card: "plain" }, { path: "/dex/:kind/:slot", title: "Slot {slot}", description: "D", index: true, card: "plain" }] } as unknown as Parameters<typeof defineApp>[0]);
    sayHead("/dex/eq/s1", { name: "Denali", tab: "Denali - Earthquake - Tremor" });
    expect(describe("/dex/eq/s1")).toMatchObject({ name: "Denali", title: "Denali - Earthquake - Tremor" });
    sayHead("/dex/eq/s1", { name: "Denali" });
    expect(describe("/dex/eq/s1").title).toBe("Denali · k277");
    // a tab not said (a value of it missing) is the kit's form; a name not said is the page table's
    sayHead("/dex/eq/s1", { name: "Denali", tab: "" });
    expect(describe("/dex/eq/s1").title).toBe("Denali · k277");
    sayHead("/dex/eq/s1", { name: "", tab: "" });
    expect(describe("/dex/eq/s1").title).toBe("Slot s1 · k277");
    sayHead("/dex/eq/s1", null);
  });
});
