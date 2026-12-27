// K280, what needs no browser.
//
//   1. the head does not wait on a source that is off: the reference's slot page drew an empty body for a kind there
//      is not, where it should be Not here;
//   2. a sample address with a colon in it is an address: the data step skipped it without a word;
//   3. the greatest and the least of a list, and the days from one moment to another;
//   4. a list thinned; a pick from a list that was itself made from another;
//   5. a map of a track none of whose fixes has a place says so.
//
// holds 1 to 4 in a browser, with a tab that alone changes and the note for reads never made.
import { afterAll, describe as group, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { standard } from "../bin/pagedata";
import { parseExpr } from "../bin/pagelang/expr";
import { PageFault } from "../bin/pagelang/fault";
import { writeGen } from "../bin/pagelang/gen";
import { readPage } from "../bin/pagelang/read";
import { declaredPages } from "../bin/pagepaths";
import { defineApp } from "../src/app";
import { GeoMap } from "../src/components/GeoMap";
import * as R from "../src/lib/pagerun";

const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
const page = (head: string, data: string, layout = "  - prose: \"{$data.slot.summary.name}\"\n") => `page:\n  path: /dex/:kind/:slot\n  title: "Slot {$param.slot}"\n  description: D\n${head}data:\n  kinds: { api: /api/v1/dex/kinds }\n  kind: { from: $data.kinds, where: $item.kind == $param.kind }\n${data}layout:\n${layout}`;
const fault = (head: string, data: string, layout?: string): string => { try { readPage(page(head, data, layout), "src/pages/slot.page.yaml", "slot"); } catch (e) { if (e instanceof PageFault) return e.what; throw e; } return "no fault: it read"; };
function app(text: string): string {
  const dir = mkdtempSync(join(tmpdir(), "kit-k280-")); temps.push(dir);
  mkdirSync(join(dir, "src/pages"), { recursive: true });
  writeFileSync(join(dir, "src/pages/slot.page.yaml"), text);
  writeGen(dir);
  return readFileSync(join(dir, "src/gen/pages/Slot.tsx"), "utf8");
}
const SLOT = (when: string) => `  slot: { api: "/api/v1/dex/{$param.kind}/{$param.slot}"${when} }\n`;
const TRACK = "  track: { from: $data.slot.dossier.track, columns: $data.slot.dossier.track_columns }\n";

group("item 1: the head does not wait on a source that is off", () => {
  test("a source with a condition of its own is settled when it has answered, or is off", () => {
    const src = app(page("  head: { title: \"{$data.slot.summary.name}\" }\n  found: $data.kind\n", SLOT(", when: $data.kind")));
    const lines = src.split("\n").map((l) => l.trim());
    expect(lines).toContain(`const ready = api_kinds.fresh && (api_slot.fresh || api_slot.state === "off");`);
    // so for a kind there is not, "found" is read though the slot is never asked: Not here
    expect(lines).toContain(`const gone = A.notFound(api_slot) || (ready && !R.truthy(DATA.kind));`);
    expect(lines).toContain(`R.usePageHead(gone ? "gone" : ready ? { name: R.text(R.get(DATA.slot, ["summary","name"])) } : null);`);
    // a source with no condition is waited on as it was
    const plain = app(page("  head: { title: \"{$data.slot.summary.name}\" }\n  found: $data.kind\n", SLOT(""))).split("\n").map((l) => l.trim());
    expect(plain).toContain(`const ready = api_kinds.fresh && api_slot.fresh;`);
  });
});

group("item 2: a sample address with a colon in it", () => {
  test("is an address for the data step, where a path with a parameter is not", () => {
    const pages = declaredPages([{ path: "/" }, { path: "/dex/:kind/:slot", samples: ["/dex/cme/2010-04-03T09:54:00-CME-001", "/dex/entry/cneos:1988-04-15%2003:03:10", "/dex/eq/ak002e435qpj"] }, { path: "/a/*" }, { path: "/b/[id]" }, { path: "/c:d" }, { path: "/w", writeup: "/w.md" }]);
    expect(standard(pages as never).map((p) => p.path)).toEqual(["/", "/c:d", "/dex/cme/2010-04-03T09:54:00-CME-001", "/dex/entry/cneos:1988-04-15%2003:03:10", "/dex/eq/ak002e435qpj"]);
  });
});

group("item 3: the greatest and the least of a list, and the days between two moments", () => {
  test("what may be written", () => {
    expect(parseExpr("max($data.track.wind_kt)")).toEqual({ op: "max", a: { op: "path", root: "data", path: ["track", "wind_kt"] } });
    expect(parseExpr("min($data.track.pressure_mb) < 950")).toMatchObject({ op: "<", a: { op: "min" } });
    expect(parseExpr("days(min($data.track.t), max($data.track.t)) > 1")).toMatchObject({ op: ">", a: { op: "days", a: { op: "min" }, b: { op: "max" } } });
    for (const no of ["max()", "max($data.a, $data.b)", "days($data.a)", "days()", "days($data.a, $data.b, $data.c)", "max $data.a"]) expect(() => parseExpr(no)).toThrow();
    expect(fault("", SLOT(""), "  - when: max($data.nope.x) > 1\n    do:\n      - prose: x\n")).toContain("\"$data.nope\" names no source of this page");
    const src = app(page("", SLOT("") + TRACK, "  - prose: \"Peak {max($data.track.wind_kt)} kt, {days(min($data.track.t), max($data.track.t))|round:1} days\"\n  - when: max($data.track.wind_kt) >= 64\n    do:\n      - prose: A hurricane\n"));
    expect(src).toContain(`R.text(R.most(R.get(DATA.track, ["wind_kt"])))`);
    expect(src).toContain(`R.fmt.round(R.days(R.least(R.get(DATA.track, ["t"])), R.most(R.get(DATA.track, ["t"]))), 1)`);
    expect(src).toContain(`{R.ge(R.most(R.get(DATA.track, ["wind_kt"])), 64) ? (`);
    // alone as a condition each is a yes or a no, as a value alone is
    const alone = app(page("", SLOT("") + TRACK, "  - when: max($data.track.wind_kt) and days($data.slot.a, $data.slot.b)\n    do:\n      - prose: x\n  - when: not min($data.track.wind_kt)\n    do:\n      - prose: y\n"));
    expect(alone).toContain(`{(R.truthy(R.most(R.get(DATA.track, ["wind_kt"]))) && R.truthy(R.days(R.get(DATA.slot, ["a"]), R.get(DATA.slot, ["b"])))) ? (`);
    expect(alone).toContain(`{!R.truthy(R.least(R.get(DATA.track, ["wind_kt"]))) ? (`);
  });
  test("of numbers where the list has any, else of moments, else nothing", () => {
    expect(R.most([30, null, 150, "n/a", 45])).toBe(150);
    expect(R.least([30, null, 150, "n/a", 45])).toBe(30);
    expect(R.most(["1008.0", " 902 ", "1e3", "0x10"])).toBe(1008);          // words that are plain decimals, and no others
    expect(R.least(["1008.0", " 902 ", "1e3", "0x10"])).toBe(902);
    expect(R.most([-3, -1, -2])).toBe(-1);
    expect(R.least([0, 5])).toBe(0);
    // moments, given as they are written; a day alone is its midnight
    const times = ["2005-08-25T18:00:00Z", "2005-08-23T18:00:00Z", "not a time", null, "2005-08-31T06:00:00Z", "2005-08-24"];
    expect(R.least(times)).toBe("2005-08-23T18:00:00Z");
    expect(R.most(times)).toBe("2005-08-31T06:00:00Z");
    // a number among moments: the list has numbers, so it is their greatest
    expect(R.most(["2005-08-25T18:00:00Z", 7])).toBe(7);
    for (const none of [[], null, undefined, "words", ["a", "b"], [null, {}], [true]]) { expect(R.most(none)).toBeNull(); expect(R.least(none)).toBeNull(); }
    expect(R.most(5)).toBe(5);                                             // one value is a list of one
    // 100,000 of them, without the stack a spread would need
    const big = Array.from({ length: 100_000 }, (_, i) => (i * 7919) % 100_003);
    expect(R.most(big)).toBe(Math.max(...big.slice(0, 1000), big.reduce((a, b) => (b > a ? b : a))));
  });
  test("the days from one moment to another", () => {
    expect(R.days("2005-08-23T18:00:00Z", "2005-08-31T06:00:00Z")).toBe(7.5);
    expect(R.days("2005-08-31T06:00:00Z", "2005-08-23T18:00:00Z")).toBe(-7.5);
    expect(R.days("2005-08-23", "2005-08-24")).toBe(1);
    expect(R.days("2005-08-23T18:00:00Z", "2005-08-23T18:00:00Z")).toBe(0);
    for (const [a, b] of [[null, "2005-08-23"], ["2005-08-23", undefined], ["yesterday", "2005-08-23"], [1124820000000, "2005-08-23"], ["2005-13-45", "2005-08-23"], ["", ""]] as const) expect(R.days(a, b)).toBeNull();
    // through the kit's own greatest and least, as a page writes it
    const t = ["2005-08-25T18:00:00Z", "2005-08-23T18:00:00Z", "2005-08-31T06:00:00Z"];
    expect(R.fmt.round(R.days(R.least(t), R.most(t)), 1)).toBe("7.5");
    expect(R.days(R.least([]), R.most([]))).toBeNull();
  });
});

group("item 4: a list thinned, and a pick from a list made from another", () => {
  test("thin: at most so many, evenly, the first and the last among them", () => {
    const rows = Array.from({ length: 4724 }, (_, i) => ({ i }));
    const thin = R.each(rows, { thin: 2000 }) as { i: number }[];
    expect(thin.length).toBe(2000);
    expect([thin[0]!.i, thin.at(-1)!.i]).toEqual([0, 4723]);
    expect(thin.every((r, k) => k === 0 || r.i > thin[k - 1]!.i)).toBe(true);                // in order, none twice
    expect(Math.max(...thin.slice(1).map((r, k) => r.i - thin[k]!.i))).toBeLessThanOrEqual(3); // evenly: no long gap
    expect((R.each([1, 2, 3, 4, 5], { thin: 3 }) as number[])).toEqual([1, 3, 5]);
    expect((R.each([1, 2, 3, 4, 5], { thin: 2 }) as number[])).toEqual([1, 5]);
    // fewer than that already, or no sensible number: as they are
    for (const n of [5, 9, 1, 0, -3, NaN, Infinity]) expect((R.each([1, 2, 3, 4, 5], { thin: n }) as number[])).toEqual([1, 2, 3, 4, 5]);
    // after where and limit: thinned is what is left of them
    expect((R.each(Array.from({ length: 100 }, (_, i) => i), { where: (x) => (x as number) % 2 === 0, limit: 10, thin: 4 }) as number[])).toEqual([0, 6, 12, 18]);
  });
  test("what a page file may say: thin on an each and on a list prop's each", () => {
    const src = app(page("", SLOT("") + TRACK, "  - each: $data.track\n    thin: 2000\n    do:\n      - prose: \"{$item.t}\"\n  - widget: GeoMap\n    label: Track\n    lines:\n      - id: t\n        label: T\n        fixes: { each: $data.track, thin: 2000, as: { lon: $item.lon, lat: $item.lat } }\n"));
    expect(src).toContain(`R.each(DATA.track, { thin: R.num(2000) })`);
    expect(fault("", SLOT("") + TRACK, "  - each: $data.track\n    thin: $data.nope\n    do:\n      - prose: x\n")).toContain("\"$data.nope\" names no source of this page");
    expect(fault("", SLOT("") + TRACK, "  - each: $data.track\n    every: 2\n    do:\n      - prose: x\n")).toContain("\"every\" is not something an each has. It has each, where, sort, limit, thin, key, do, empty");
  });
  test("a pick from a list made from another: rows by their columns, or every match; one picked item is not picked from again", () => {
    const more = (s: string) => fault("", SLOT("") + TRACK + s, "  - prose: \"{count($data.windy)}\"\n");
    expect(more("  windy: { from: $data.track, where: $item.wind_kt > 0, all: true }\n")).toBe("no fault: it read");
    expect(more("  windy: { from: $data.track, where: $item.wind_kt > 0, all: true }\n  strong: { from: $data.windy, where: $item.wind_kt >= 64, all: true }\n")).toBe("no fault: it read");
    expect(more("  peak: { from: $data.track, where: $item.wind_kt == max($data.track.wind_kt) }\n  windy: { from: $data.peak, key: a }\n")).toContain("\"from\" names a source that is read (static or api), not one made from another: \"peak\" is");
    // written above it: a list made below is not there yet
    expect(fault("", SLOT("") + "  windy: { from: $data.track, where: $item.wind_kt > 0, all: true }\n" + TRACK, "  - prose: \"{count($data.windy)}\"\n")).toContain("\"from\" names a source that is read (static or api), not one made from another: \"track\" is");
    expect(more("  windy: { from: $data.windy, where: $item.wind_kt > 0, all: true }\n")).toContain("\"from\" names a source that is read (static or api), not one made from another: \"windy\" is");
    const src = app(page("", SLOT("") + TRACK + "  windy: { from: $data.track, where: $item.wind_kt > 0, all: true }\n  peak: { from: $data.track, where: $item.wind_kt == max($data.track.wind_kt) }\n", "  - prose: \"{count($data.windy)} with wind; the peak at {$data.peak.t}\"\n"));
    const at = (s: string) => src.indexOf(s);
    expect(at(`DATA.track = R.namedRows(`)).toBeGreaterThan(0);
    expect(at(`DATA.windy = R.each(DATA.track, { where: (item) => R.gt(R.get(item, ["wind_kt"]), 0) });`)).toBeGreaterThan(at(`DATA.track = R.namedRows(`));
    expect(at(`DATA.peak = R.pick(DATA.track, { where: (item) => R.eq(R.get(item, ["wind_kt"]), R.most(R.get(DATA.track, ["wind_kt"]))) });`)).toBeGreaterThan(at(`DATA.track = R.namedRows(`));
    expect(src).toContain("{api_slot.has ? (");
  });
});

group("item 5: a map of a track with no fix to draw", () => {
  test("says so, as a map with nothing at all does; a track with a fix does not", () => {
    defineApp({ name: "k280", title: "K280", tagline: "t", site: "https://k280.invalid", logo: "/logo.svg", doors: [], pages: [{ path: "/", title: "Home", description: "Home.", index: true, card: "plain" }] } as unknown as Parameters<typeof defineApp>[0]);
    const map = (lines: { id: string; label: string; fixes: { lon: number; lat: number }[] }[], noPlace?: "words") => renderToString(createElement(GeoMap, { label: "A track", lines, ...(noPlace ? { noPlace } : {}) }));
    expect(map([{ id: "t", label: "T", fixes: [] }], "words")).toContain(`data-k="geo-none"`);
    expect(map([], "words")).toContain(`data-k="geo-none"`);
    expect(map([{ id: "t", label: "T", fixes: [{ lon: 1, lat: 2 }, { lon: 2, lat: 3 }] }], "words")).not.toContain(`data-k="geo-none"`);
    expect(map([{ id: "a", label: "A", fixes: [] }, { id: "b", label: "B", fixes: [{ lon: 1, lat: 2 }] }], "words")).not.toContain(`data-k="geo-none"`);
    // a hand-written map that does not ask stays a bare globe
    expect(map([{ id: "t", label: "T", fixes: [] }])).not.toContain(`data-k="geo-none"`);
  });
});
