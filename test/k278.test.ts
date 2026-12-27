// K278, what needs no browser.
//
//   1. a record's fields as rows (`fields`): a slot's facts, each with its own form, a rule on a value by kind, zero
//      counts left out; and the rest of its record, each value said by what it is;
//   2. one series per numeric field of a list (`series`), a missing reading kept as a gap;
//   3. the `auto` formatter; Stats holding an each of Stat;
//   4. a link whose address has a value missing is words alone (a row with no id linked to "/dex/eq/");
//   5. a source that is off against one that waits.
//
// holds each in a browser.
import { afterAll, describe as group, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PageFault } from "../bin/pagelang/fault";
import { writeGen } from "../bin/pagelang/gen";
import { readPage } from "../bin/pagelang/read";
import { useApi } from "../src/lib/pageapi";
import * as R from "../src/lib/pagerun";
import type { FieldsSource, SeriesSource } from "../src/types/page";

const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
const page = (data: string, layout = "  - prose: \"{count($data.facts)}\"\n") => `page:\n  path: /dex/:kind/:slot\n  title: "Slot {$param.slot}"\n  description: D\ndata:\n  slot: { api: "/api/v1/dex/{$param.kind}/{$param.slot}" }\n${data}layout:\n${layout}`;
const reads = (data: string, layout?: string) => readPage(page(data, layout), "src/pages/slot.page.yaml", "slot");
const fault = (data: string, layout?: string): string => { try { reads(data, layout); } catch (e) { if (e instanceof PageFault) return e.what; throw e; } return "no fault: it read"; };
function app(text: string): string {
  const dir = mkdtempSync(join(tmpdir(), "kit-k278-")); temps.push(dir);
  mkdirSync(join(dir, "src/pages"), { recursive: true });
  writeFileSync(join(dir, "src/pages/slot.page.yaml"), text);
  writeGen(dir);
  return readFileSync(join(dir, "src/gen/pages/Slot.tsx"), "utf8");
}
const FACTS = "  facts:\n    fields: [$data.slot.summary, $data.slot.dossier]\n    keys:\n      - { key: magnitude, label: Magnitude, text: \"M{$item.value|round:1}\", when: \"$param.kind in ['eq', 'gfz_eq']\" }\n      - { key: magnitude, label: Magnitude, text: \"{$item.value} {$item.record.magnitude_type}\", when: $item.record.magnitude_type }\n      - { key: [n_obs, n_fixes], label: Observations, zero: false }\n      - status\n    limit: 4\n";

group("item 1: a record's fields as rows", () => {
  test("what a page file may say of it", () => {
    const d = reads(FACTS).data.facts as FieldsSource;
    expect(d).toMatchObject({ kind: "fields", rest: false, limit: 4, of: [{ op: "path", root: "data", path: ["slot", "summary"] }, { op: "path", root: "data", path: ["slot", "dossier"] }] });
    expect(d.keys.map((k) => k.key)).toEqual([["magnitude"], ["magnitude"], ["n_obs", "n_fixes"], ["status"]]);
    expect(d.keys[0]!.when).toMatchObject({ op: "in" });
    expect(d.keys[2]).toMatchObject({ zero: false });
    expect(d.keys[3]).toEqual({ key: ["status"] });
    const rest = reads("  facts: { fields: $data.slot.dossier, rest: true, hide: [kind, slot_id], labels: { start_utc: Started, n: 7 } }\n").data.facts as FieldsSource;
    expect(rest).toMatchObject({ rest: true, keys: [], hide: ["kind", "slot_id"], labels: { start_utc: "Started", n: "7" } });
    expect((reads("  hidden: { static: hidden, export: HIDDEN }\n  facts: { fields: $data.slot.dossier, rest: true, hide: $data.hidden }\n").data.facts as FieldsSource).hide).toEqual({ op: "path", root: "data", path: ["hidden"] });
    const one = (s: string) => fault(`  facts: ${s}\n`);
    expect(one("{ fields: $data.slot.dossier }")).toContain("a source of a record's fields says which: \"keys\", \"rest: true\", or both");
    expect(one("{ fields: the dossier, rest: true }")).toContain("\"fields\" is the record whose fields are the rows ($data.slot.dossier), or a list of records");
    expect(one("{ fields: [], rest: true }")).toContain("\"fields\" is the record whose fields are the rows");
    expect(one("{ fields: $data.nope, rest: true }")).toContain("\"$data.nope\" names no source of this page");
    expect(one("{ fields: $data.slot, rest: yes please }")).toContain("\"rest\" is true or false");
    expect(one("{ fields: $data.slot, keys: [] }")).toContain("\"keys\" is a list of fields and how each is said");
    expect(one("{ fields: $data.slot, keys: [7] }")).toContain("an entry of \"keys\" is a field's name, or a map of key, label, text, when and zero");
    expect(one("{ fields: $data.slot, keys: [{ key: \"a b\" }] }")).toContain("\"key\" is the field this entry is for: its name (depth_km), a pattern with * (*_id), or a list of them");
    expect(one("{ fields: $data.slot, keys: [constructor] }")).toContain("a field is named by its name (depth_km) or a pattern with * (*_id)");
    expect(one("{ fields: $data.slot, keys: [{ key: a, format: number }] }")).toContain("\"format\" is not something an entry of keys has. It has key, label, text, when, zero");
    expect(one("{ fields: $data.slot, keys: [{ key: a, zero: 0 }] }")).toContain("\"zero\" is true or false");
    expect(one("{ fields: $data.slot, keys: [{ key: a, text: \"{$data.nope.x}\" }] }")).toContain("\"$data.nope\" names no source of this page");
    expect(one("{ fields: $data.slot, rest: true, hide: 7 }")).toContain("\"hide\" is the fields that are never rows");
    expect(one("{ fields: $data.slot, rest: true, labels: [a] }")).toContain("\"labels\" is a map of a field's name to its words");
    expect(one("{ fields: $data.slot, rest: true, limit: 0 }")).toContain("\"limit\" is how many at most, a whole number of 1 or more");
    expect(one("{ fields: $data.slot, rest: true, sort: key }")).toContain("\"sort\" is not something a source of a record's fields has");
    expect(one("{ fields: $data.facts, rest: true }")).toContain("a source cannot be made from itself ($data.facts)");
    // outside an entry of keys there is no $item
    expect(fault("  facts: { fields: $item.record, rest: true }\n")).toContain("\"$item\" is an item of a list");
    // it reads the sources above it
    expect(fault("  a: { fields: $data.b, rest: true }\n  b: { first: [$data.slot.name] }\n", "  - prose: \"{count($data.a)}\"\n")).toContain("\"a\" reads \"b\", which is written below it: a source of a record's fields reads the sources above it");
  });
  test("what the compiler writes", () => {
    const src = app(page(FACTS, "  - widget: Stats\n    children:\n      - each: $data.facts\n        key: key\n        do:\n          - { widget: Stat, k: \"{$item.label}\", v: \"{$item.text}\" }\n")).replace(/"pg\.slot\.[0-9a-f]+"/g, '"KEY"');
    expect(src).toContain(`DATA.facts = R.fields([R.get(DATA.slot, ["summary"]), R.get(DATA.slot, ["dossier"])], { keys: [{ key: ["magnitude"], label: R.words("KEY", "Magnitude"), text: (item) => ["M", R.fmt.round(R.get(item, ["value"]), 1)].join(""), when: () => R.isIn(R.text(params["kind"]), ["eq", "gfz_eq"]) }, { key: ["magnitude"], label: R.words("KEY", "Magnitude"), text: (item) => [R.text(R.get(item, ["value"])), " ", R.text(R.get(item, ["record","magnitude_type"]))].join(""), when: (item) => R.truthy(R.get(item, ["record","magnitude_type"])) }, { key: ["n_obs","n_fixes"], label: R.words("KEY", "Observations"), zero: false }, { key: ["status"] }], limit: 4 });`);
    // made once the slot is here, and what shows it waits for the slot
    expect(src.indexOf("DATA.slot = api_slot.data;")).toBeLessThan(src.indexOf("DATA.facts = R.fields("));
    expect(src).toContain("{api_slot.has ? (");
    // Stats holds an each of Stat
    expect(src).toContain(`<Stat k={R.text(R.get(item, ["label"]))} v={R.text(R.get(item, ["text"]))} />`);
    const rest = app(page("  hidden: { api: /api/v1/hidden }\n  facts: { fields: $data.slot.dossier, rest: true, hide: $data.hidden, labels: { start_utc: Started } }\n")).replace(/"pg\.slot\.[0-9a-f]+"/g, '"KEY"');
    expect(rest).toContain(`DATA.facts = R.fields([R.get(DATA.slot, ["dossier"])], { keys: [], rest: true, hide: DATA.hidden, labels: { "start_utc": R.words("KEY", "Started") } });`);
    expect(rest).toContain("{api_hidden.has && api_slot.has ? (");     // the list of what is hidden is read too
  });
  test("Stats holds only Stat, in an each or a when as well", () => {
    const stats = (inside: string) => fault(FACTS, `  - widget: Stats\n    children:\n${inside}`);
    expect(stats("      - when: count($data.facts) > 0\n        do:\n          - each: $data.facts\n            do:\n              - { widget: Stat, k: a, v: b }\n")).toBe("no fault: it read");
    expect(stats("      - each: $data.facts\n        do:\n          - prose: x\n")).toContain("Stats holds only Stat");
    expect(stats("      - each: $data.facts\n        do:\n          - { widget: Stat, k: a, v: b }\n          - { widget: Tag, text: x }\n")).toContain("Stats holds only Stat");
    expect(stats("      - prose: x\n")).toContain("Stats holds only Stat");
  });
  test("at run time: the fields named, in the order written; the first entry that is for a field and whose when is so", () => {
    const summary = { magnitude: 7.94, magnitude_type: "Mw", depth_km: 4, n_obs: 0, status: "reviewed", note: "  ", nested: { a: 1 }, rows: [{ a: 1 }], none: null, n_fixes: 34 };
    const dossier = { depth_km: 4.2567, extra: "from the dossier" };
    const forms = (eq: boolean): R.FieldForms => ({ keys: [
      { key: ["magnitude"], label: "Magnitude", text: (i) => `M${R.fmt.round(i.value, 1)}`, when: () => eq },
      { key: ["magnitude"], label: "Magnitude", text: (i) => `${R.text(i.value)} ${R.text(i.record.magnitude_type)}`, when: (i) => R.truthy(i.record.magnitude_type) },
      { key: ["n_obs", "n_fixes"], label: "Observations", zero: false },
      { key: ["depth_km"], label: "Depth", text: (i) => `${R.fmt.auto(i.value)} km` },
      { key: ["status"] }, { key: ["nested"] }, { key: ["note"] }, { key: ["missing"] },
    ] });
    expect(R.fields([summary, dossier], forms(true)).map((r) => `${r.label}: ${r.text}`)).toEqual(["Magnitude: M7.9", "Observations: 34", "Depth: 4.257 km", "status: reviewed"]);
    expect(R.fields([summary, dossier], forms(false))[0]).toEqual({ key: "magnitude", label: "Magnitude", value: 7.94, text: "7.94 Mw" });
    // a later record's field is over an earlier one's; one record alone
    expect(R.fields([dossier, summary], forms(true)).find((r) => r.key === "depth_km")!.text).toBe("4 km");
    // no entry for it whose when is so: no row (an entry with no when, written last, is what says it plainly)
    expect(R.fields([{ magnitude: 2 }], forms(false))).toEqual([]);
    expect(R.fields([{ magnitude: 2 }], { keys: [...forms(false).keys, { key: ["magnitude"], label: "Magnitude" }] })).toEqual([{ key: "magnitude", label: "Magnitude", value: 2, text: "2" }]);
    // limit
    expect(R.fields([summary, dossier], { ...forms(true), limit: 2 }).map((r) => r.key)).toEqual(["magnitude", "n_fixes"]);
    // a measured 0 is a row; a count of 0 with zero: false is not
    expect(R.fields([{ depth_km: 0, n_obs: 0 }], forms(true)).map((r) => `${r.key}=${r.text}`)).toEqual(["depth_km=0 km"]);
    expect(R.fields([{ n_obs: "0" }, null, "words", [1]], forms(true))).toEqual([]);
    // a field with nothing in it is no row, though its entry has words of its own (it read "Depth: km")
    expect(R.fields([{ depth_km: null, status: "  " }, { magnitude: "" }], forms(true))).toEqual([]);
  });
  test("with rest: every field in the record's own order, each said by what it is; a pattern for those that are not", () => {
    const rec = { kind: "eq", start_utc: "2002-11-03T22:12:41Z", day: "2002-11-03", event_id: 6186123, launch_year: 2002, n: 1234567.891234, reviewed: true, gone: false, tags: ["a", null, "b"], note: "", nested: { a: 1 }, rows: [{ a: 1 }], mixed: [1, { a: 1 }], name: "Denali" };
    const rows = R.fields([rec], { keys: [{ key: ["*_id", "*year*"], text: (i) => R.text(i.value) }], rest: true, hide: ["kind", "name"], labels: { start_utc: "Started" } });
    expect(rows.map((r) => `${r.label}: ${r.text}`)).toEqual(["Started: November 3, 2002, 22:12 UTC", "day: November 3, 2002", "event_id: 6186123", "launch_year: 2002", "n: 1,234,567.891", "reviewed: yes", "gone: no", "tags: a, b"]);
    expect(R.fields([rec], { keys: [], rest: true, hide: R.list(null) }).length).toBe(10);
    expect(R.fields([rec], { keys: [], rest: true, hide: "kind" }).some((r) => r.key === "kind")).toBe(false);   // a list from data that is one name
    // keys with a pattern, and no rest: the fields it is for, in the record's order
    expect(R.fields([rec], { keys: [{ key: ["*_id", "*year*"] }, { key: ["n"] }] }).map((r) => r.key)).toEqual(["event_id", "launch_year", "n"]);
    // names every object has are no fields
    expect(R.fields([JSON.parse(`{"__proto__": {"x": 1}, "constructor": "c", "ok": 1}`)], { keys: [], rest: true }).map((r) => r.key)).toEqual(["ok"]);
  });
  test("a pattern: * is any run of characters", () => {
    for (const [p, k, want] of [["*_id", "event_id", true], ["*_id", "_id", true], ["*_id", "id", false], ["*_id", "event_ident", false], ["*year*", "launch_year", true], ["*year*", "year", true], ["*year*", "yeast", false],
      ["n_*", "n_obs", true], ["n_*", "n", false], ["a*b*c", "aXbYc", true], ["a*b*c", "abc", true], ["a*b*c", "acb", false], ["a*a", "a", false], ["a*a", "aa", true], ["*", "anything", true], ["depth_km", "depth_km", true], ["depth_km", "depth_km2", false], ["a.c", "abc", false]] as const)
      expect(`${p} ${k} ${R.named(p, k)}`).toBe(`${p} ${k} ${want}`);
  });
});

group("item 2: one series per numeric field of a list", () => {
  test("what a page file may say of it, and what the compiler writes", () => {
    const d = reads("  track: { from: $data.slot.dossier.track, columns: $data.slot.dossier.track_columns }\n  readings: { series: $data.track, x: [time_utc, date], not: [lat, lon, \"*_id\"], only: [wind_kt], labels: { wind_kt: \"Wind, kt\" }, limit: 3 }\n", "  - { widget: Plot, label: Readings, series: $data.readings }\n").data.readings as SeriesSource;
    expect(d).toMatchObject({ kind: "series", of: { op: "path", root: "data", path: ["track"] }, x: ["time_utc", "date"], not: ["lat", "lon", "*_id"], only: ["wind_kt"], labels: { wind_kt: "Wind, kt" }, limit: 3 });
    const one = (s: string) => fault(`  readings: ${s}\n`, "  - prose: \"{count($data.readings)}\"\n");
    expect(one("{ series: $data.slot.track }")).toContain("a source of series says which field is a row's x");
    expect(one("{ series: the track, x: t }")).toContain("\"series\" is the list of rows the series are read from ($data.track)");
    expect(one("{ series: $data.slot.track, x: [] }")).toContain("\"x\" is the field that is a row's x, or a list of them tried in order");
    expect(one("{ series: $data.slot.track, x: \"*\" }")).toContain("\"x\" is the field that is a row's x");
    expect(one("{ series: $data.slot.track, x: t, not: [7] }")).toContain("\"not\" is the fields that are no series");
    expect(one("{ series: $data.slot.track, x: t, only: \"*_kt\" }")).toContain("\"only\" is the fields that are series, in order");
    expect(one("{ series: $data.slot.track, x: t, limit: 1.5 }")).toContain("\"limit\" is how many at most");
    expect(one("{ series: $data.slot.track, x: t, y: wind }")).toContain("\"y\" is not something a source of series has. It has series, x, not, only, labels, limit");
    expect(one("{ series: $data.readings, x: t }")).toContain("a source cannot be made from itself");
    const src = app(page("  track: { from: $data.slot.dossier.track, columns: $data.slot.dossier.track_columns }\n  readings: { series: $data.track, x: [time_utc, date], not: [lat, lon, \"*_id\"], labels: { wind_kt: \"Wind, kt\" }, limit: 3 }\n", "  - { widget: Plot, label: Readings, series: $data.readings }\n")).replace(/"pg\.slot\.[0-9a-f]+"/g, '"KEY"');
    expect(src).toContain(`DATA.readings = R.seriesOf(DATA.track, { x: ["time_utc","date"], not: ["lat","lon","*_id"], labels: { "wind_kt": R.words("KEY", "Wind, kt") }, limit: 3 });`);
    expect(src.indexOf("DATA.track = R.namedRows(")).toBeLessThan(src.indexOf("DATA.readings = R.seriesOf("));
    // a Plot keeps a point whose y is missing: the shape its series are held to says so
    expect(src).toContain(`series={(R.records(DATA.readings, {"name":"text","points":{"list":{"record":{"x":"moment","y":"number~","label":"text?","id":"text?","lo":"number?","hi":"number?","href":"own?"}}},"axis":"text?","kind":"text?","colour":"number?","dash":"text?","labels":"flag?"}) as never)}`);
  });
  test("at run time: a series a field, a missing reading a point with no y, a row with no x left out", () => {
    const track = [
      { lat: 1, lon: 2, time_utc: "T00", wind_kt: 30, pressure_mb: "1008.0", fix_id: 1, name: "a" },
      { lat: 1, lon: 2, time_utc: "T06", wind_kt: null, pressure_mb: "1004.5", fix_id: 2 },
      { lat: 1, lon: 2, wind_kt: 99, pressure_mb: 1 },                                              // no x: left out
      { lat: 1, lon: 2, date: "T12", wind_kt: 50, pressure_mb: "n/a", fix_id: 3, once: 7 },          // its x is the second of the names tried
      "words", null, [1, 2],
      { lat: 1, lon: 2, time_utc: "T18", wind_kt: 45, fix_id: 4 },
    ];
    const s = R.seriesOf(track, { x: ["time_utc", "date"], not: ["lat", "lon", "*_id"], labels: { wind_kt: "Wind, kt" } });
    expect(s).toEqual([
      { key: "wind_kt", name: "Wind, kt", points: [{ x: "T00", y: 30 }, { x: "T06", y: null }, { x: "T12", y: 50 }, { x: "T18", y: 45 }] },
      { key: "pressure_mb", name: "Pressure mb", points: [{ x: "T00", y: 1008 }, { x: "T06", y: 1004.5 }, { x: "T12", y: null }, { x: "T18", y: null }] },
    ]);
    // shaped as a Plot's series are, the missing readings are still there
    const shaped = R.records(s, { name: "text", points: { list: { record: { x: "moment", y: "number~" } } } });
    expect((shaped[0]!.points as { y: number | null }[]).map((p) => p.y)).toEqual([30, null, 50, 45]);
    expect(R.seriesOf(track, { x: ["time_utc", "date"] }).map((x) => x.key)).toEqual(["lat", "lon", "wind_kt", "pressure_mb", "fix_id"]);
    expect(R.seriesOf(track, { x: ["time_utc", "date"], only: ["pressure_mb", "wind_kt", "name", "nope"] }).map((x) => x.key)).toEqual(["pressure_mb", "wind_kt"]);
    expect(R.seriesOf(track, { x: ["time_utc", "date"], not: ["*"], limit: 1 })).toEqual([]);
    expect(R.seriesOf(track, { x: ["time_utc", "date"], limit: 1 }).map((x) => x.key)).toEqual(["lat"]);
    expect(R.seriesOf(track, { x: ["nope"] })).toEqual([]);
    expect(R.seriesOf(null, { x: ["t"] })).toEqual([]);
    expect(R.seriesOf([{ t: 1, constructor: 5 }, { t: 2, constructor: 6 }], { x: ["t"] })).toEqual([]);
    // a number is an x too (a plot against a value)
    expect(R.seriesOf([{ depth: 0, temp: 20 }, { depth: 10, temp: 12 }], { x: ["depth"] })).toEqual([{ key: "temp", name: "Temp", points: [{ x: 0, y: 20 }, { x: 10, y: 12 }] }]);
  });
});

group("item 3: a value said by what it is", () => {
  test("auto", () => {
    expect(R.fmt.auto(1234567.891234)).toBe("1,234,567.891");
    expect(R.fmt.auto(4)).toBe("4");
    expect(R.fmt.auto(0)).toBe("0");
    expect(R.fmt.auto(true)).toBe("yes");
    expect(R.fmt.auto(false)).toBe("no");
    expect(R.fmt.auto("2002-11-03T22:12:41Z")).toBe("November 3, 2002, 22:12 UTC");
    expect(R.fmt.auto("2002-11-03")).toBe("November 3, 2002");
    expect(R.fmt.auto("2002")).toBe("2002");                              // a year written as words stays as written
    expect(R.fmt.auto("2002-13-45T99:99")).toBe("2002-13-45T99:99");      // not a moment: as it is
    expect(R.fmt.auto("  Denali  ")).toBe("Denali");
    expect(R.fmt.auto(["a", null, 2, "", true])).toBe("a, 2, yes");
    for (const nothing of [null, undefined, NaN, Infinity, {}, { a: 1 }, [{ a: 1 }], [1, { a: 1 }]]) expect(R.fmt.auto(nothing)).toBe("");
    // as a formatter in text
    expect(app(page("", "  - prose: \"{$data.slot.summary.depth_km|auto} km\"\n"))).toContain(`R.fmt.auto(R.get(DATA.slot, ["summary","depth_km"]))`);
    expect(fault("", "  - prose: \"{$data.slot.x|auto:2}\"\n")).toContain("auto takes 0 arguments, not 1");
  });
});

group("item 4: a link whose address has a value missing", () => {
  test("is words alone", () => {
    const src = app(page("", "  - widget: Table\n    rows: $data.slot.near\n    key: name\n    cols:\n      - { head: Near, field: name, link: \"/dex/{$param.kind}/{$item.slot_id}\" }\n      - { head: Home, field: name, key: home, link: /dex }\n      - { head: Plain, field: name, key: plain, format: upper, link: \"/dex/{$item.slot_id}\" }\n"));
    expect(src).toContain(`cell: (item) => (R.allSaid([R.text(params["kind"]), R.get(item, ["slot_id"])]) ? R.link(["/dex/", encodeURIComponent(R.text(params["kind"])), "/", encodeURIComponent(R.text(R.get(item, ["slot_id"])))].join(""), R.text(R.get(item, ["name"]))) : R.text(R.get(item, ["name"])))`);
    // an address that is written whole is linked as it was
    expect(src).toContain(`cell: (item) => R.link("/dex", R.text(R.get(item, ["name"])))`);
    // the words alone are the cell's own, formatter and all
    expect(src).toContain(`(R.allSaid([R.get(item, ["slot_id"])]) ? R.link(["/dex/", encodeURIComponent(R.text(R.get(item, ["slot_id"])))].join(""), R.fmt.upper(R.get(item, ["name"]))) : R.fmt.upper(R.get(item, ["name"])))`);
  });
});

group("item 5: a source that is off, against one that waits", () => {
  test("off has nothing, whatever snapshot it has; one that waits has its snapshot; neither says it is reading", () => {
    const seen: Record<string, string> = {};
    const Probe = ({ name, address }: { name: string; address: string | null | undefined | false }) => { const r = useApi(address, { snapshot: { note: "from the snapshot" }, map: true }); seen[name] = `${r.state} has=${r.has} data=${JSON.stringify(r.data)} fresh=${r.fresh}`; return null; };
    renderToString(createElement("div", null, createElement(Probe, { name: "off", address: false }), createElement(Probe, { name: "waiting", address: undefined }), createElement(Probe, { name: "bad", address: null }), createElement(Probe, { name: "asked", address: "/api/v1/x" })));
    expect(seen).toEqual({
      off: "off has=false data=undefined fresh=false",
      waiting: `waiting has=true data={"note":"from the snapshot"} fresh=false`,
      bad: `failed has=true data={"note":"from the snapshot"} fresh=false`,
      asked: `reading has=true data={"note":"from the snapshot"} fresh=false`,
    });
  });
});
