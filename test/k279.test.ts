// K279, what needs no browser.
//
//   1. a map fitted to one place opens on its region, not at the greatest zoom; a few far places among many do not
//      set a fitted map's zoom;
//   2. what a map says of itself: one point as one, a track with its fixes (it said "0 points"); and a page file's
//      map with nothing to show says so;
//   3. `not` does not make a rule from nothing: it is carried inward, so the not of a comparison is the opposite
//      comparison, which does not hold either where a side is missing;
//   4. words are a number in arithmetic only as plain decimals ("0x10" was 16);
//   5. no Try again on a read whose address cannot be asked; the fault for an address names what may stand in it.
//
// hold each in a browser.
import { afterAll, describe as group, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PageFault } from "../bin/pagelang/fault";
import { writeGen } from "../bin/pagelang/gen";
import { readPage } from "../bin/pagelang/read";
import { defineApp } from "../src/app";
import { ApiLine } from "../src/components/ApiLine";
import { FIT_LEAST, FIT_ONE, fitView, projector, saidOf, wholeEarth } from "../src/lib/geo";
import type { ApiRead } from "../src/lib/pageapi";
import * as R from "../src/lib/pagerun";
import { REGISTRY } from "../src/registry/index";

const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
const page = (layout: string, data = "") => `page:\n  path: /dex/:kind\n  title: T\n  description: D\ndata:\n  kinds: { api: /api/v1/dex/kinds }\n  kind: { from: $data.kinds, where: $item.kind == $param.kind }\n${data}state:\n  n: { type: number, default: 2 }\nlayout:\n${layout}`;
const fault = (layout: string, data = ""): string => { try { readPage(page(layout, data), "src/pages/roster.page.yaml", "roster"); } catch (e) { if (e instanceof PageFault) return e.what; throw e; } return "no fault: it read"; };
function app(text: string): string {
  const dir = mkdtempSync(join(tmpdir(), "kit-k279-")); temps.push(dir);
  mkdirSync(join(dir, "src/pages"), { recursive: true });
  writeFileSync(join(dir, "src/pages/roster.page.yaml"), text);
  writeGen(dir);
  return readFileSync(join(dir, "src/gen/pages/Roster.tsx"), "utf8");
}
const when = (rule: string) => app(page(`  - when: "${rule}"\n    do:\n      - prose: x\n`)).split("\n").map((l) => l.trim()).find((l) => l.startsWith("{") && l.endsWith("? (") && !l.startsWith("{api_"))!.slice(1, -4);

group("item 1: a map fitted to what it shows", () => {
  const w = 800, h = 400, whole = wholeEarth(w, h), side = Math.min(w, h);
  test("one place opens on the region about it", () => {
    const one = fitView([{ lon: -148.29, lat: 62.37 }], w, h)!;
    expect(one).toEqual({ lon: -148.29, lat: 62.37, k: (side * 0.4) / Math.sin(FIT_ONE) });
    expect(one.k / whole).toBeGreaterThan(5);
    expect(one.k / whole).toBeLessThan(20);
    // a place 500 km away is on the map with it
    const p = projector(one, w, h), [x, y, near] = p.at(-148.29, 62.37 + 4.5);
    expect(near && Math.abs(x) < w / 2 && Math.abs(y) < h / 2).toBe(true);
    // the same place twice is one place
    expect(fitView([{ lon: 10, lat: 50 }, { lon: 10, lat: 50 }], w, h)!.k).toBe(one.k);
  });
  test("several close together open no closer than a town", () => {
    const street = fitView([{ lon: 10, lat: 50 }, { lon: 10.001, lat: 50.001 }], w, h)!;
    expect(street.k).toBeCloseTo((side * 0.4) / Math.sin(FIT_LEAST), 6);
    expect(street.k).toBeGreaterThan(fitView([{ lon: 10, lat: 50 }], w, h)!.k);       // closer than one place alone, which has nothing else to show where it is
    // and farther apart than that, as close as shows them all, as before
    const cities = fitView([{ lon: -119.8, lat: 39.5 }, { lon: -115.1, lat: 36.2 }], w, h)!;
    expect(cities.k).toBeLessThan(street.k);
    expect(cities.k).toBeGreaterThan(whole);
  });
  test("among many, a few far away do not set the zoom", () => {
    const states = Array.from({ length: 200 }, (_, i) => ({ lon: -100 + (i % 20) - 10, lat: 38 + Math.floor(i / 20) - 5 }));
    const tight = fitView(states, w, h)!;
    const withFar = fitView([...states, { lon: -155.5, lat: 19.9 }, { lon: -149.9, lat: 61.2 }, { lon: 144.8, lat: 13.5 }], w, h)!;
    expect(tight.k / whole).toBeGreaterThan(2);
    expect(withFar.k / whole).toBeGreaterThan(2);                                     // it opened on the whole Earth
    expect(Math.abs(withFar.lon - tight.lon)).toBeLessThan(3);
    // fewer than 50: 98 in 100 of them is every one, so the far one is shown too
    const few = states.slice(0, 48), fewFar = fitView([...few, { lon: 144.8, lat: 13.5 }], w, h)!;
    expect(fewFar.k).toBe(whole);
    // a fair share far away is not a few: they are shown
    const half = fitView([...states.slice(0, 60), ...Array.from({ length: 60 }, (_, i) => ({ lon: 10 + (i % 6), lat: 48 + Math.floor(i / 6) }))], w, h)!;
    const hp = projector(half, w, h);
    expect(half.k).toBeLessThan(whole * 1.5);
    for (const q of [{ lon: -110, lat: 33 }, { lon: -91, lat: 35 }, { lon: 10, lat: 48 }, { lon: 15, lat: 57 }]) { const [x, y, near] = hp.at(q.lon, q.lat); expect(`${q.lon} ${near && Math.abs(x) < w / 2 && Math.abs(y) < h / 2}`).toBe(`${q.lon} true`); }
  });
});

group("item 2: what a map says of itself", () => {
  const t = (key: string, vars?: Record<string, string | number>) => `${key}${vars ? ` ${JSON.stringify(vars)}` : ""}`;
  test("its points counted, one as one, and its tracks with their fixes", () => {
    expect(saidOf(t, 3, 0, 0)).toBe(`kit.geo.said {"n":3}`);
    expect(saidOf(t, 0, 0, 0)).toBe(`kit.geo.said {"n":0}`);
    expect(saidOf(t, 1, 0, 0)).toBe("kit.geo.saidOne");
    expect(saidOf(t, 0, 1, 34)).toBe(`kit.geo.saidTrack {"n":34}`);
    expect(saidOf(t, 0, 2, 80)).toBe(`kit.geo.saidTracks {"tracks":2,"n":80}`);
    expect(saidOf(t, 5, 1, 34)).toBe(`kit.geo.saidBoth {"n":5,"tracks":1}`);
    // the words, in each language the kit has
    for (const lang of ["en", "es", "ja"]) {
      const geo = (JSON.parse(readFileSync(join(import.meta.dir, `../src/copy/${lang}.json`), "utf8")) as { kit: { geo: Record<string, string> } }).kit.geo;
      for (const k of ["saidOne", "saidTrack", "saidTracks", "saidBoth", "listOne", "none"]) expect(`${lang} ${k} ${typeof geo[k] === "string" && geo[k]!.length > 4}`).toBe(`${lang} ${k} true`);
      expect(geo.saidTrack).toContain("{n}");
      expect(geo.saidTracks).toContain("{tracks}");
      expect(geo.listOne).not.toContain("{n}");
    }
  });
  test("a page file's map says when it has nothing to show; a hand-written one stays a bare globe unless it asks", () => {
    expect(REGISTRY.get("GeoMap")!.fixed).toEqual({ noPlace: "words" });
    const src = app(page("  - widget: GeoMap\n    label: Where\n    fit: true\n    points: { each: $data.kinds, where: \"$item.lat != 0 or $item.lon != 0\", as: { id: $item.kind, lon: $item.lon, lat: $item.lat, label: $item.kind } }\n"));
    expect(src).toContain(`noPlace={"words"}`);
    // which values count as no place is the page's to say, in the each's where
    expect(src).toContain(`R.each(DATA.kinds, { where: (item) => (R.ne(R.get(item, ["lat"]), 0) || R.ne(R.get(item, ["lon"]), 0)) })`);
  });
});

group("item 3: not does not make a rule from nothing", () => {
  test("carried inward: the not of a comparison is the opposite comparison", () => {
    expect(when("not ($data.kind.n > 25)")).toBe(`R.le(R.get(DATA.kind, ["n"]), 25)`);
    expect(when("not ($data.kind.n >= 25)")).toBe(`R.lt(R.get(DATA.kind, ["n"]), 25)`);
    expect(when("not ($data.kind.n < 25)")).toBe(`R.ge(R.get(DATA.kind, ["n"]), 25)`);
    expect(when("not ($data.kind.n <= 25)")).toBe(`R.gt(R.get(DATA.kind, ["n"]), 25)`);
    expect(when("not ($data.kind.n > 25 and $data.kind.m > 1)")).toBe(`(R.le(R.get(DATA.kind, ["n"]), 25) || R.le(R.get(DATA.kind, ["m"]), 1))`);
    expect(when("not ($data.kind.n > 25 or $data.kind.held)")).toBe(`(R.le(R.get(DATA.kind, ["n"]), 25) && !R.truthy(R.get(DATA.kind, ["held"])))`);
    expect(when("not not ($data.kind.n > 25)")).toBe(`R.gt(R.get(DATA.kind, ["n"]), 25)`);
    expect(when("not (not $data.kind.held and $data.kind.n > 1)")).toBe(`(R.truthy(R.get(DATA.kind, ["held"])) || R.le(R.get(DATA.kind, ["n"]), 1))`);
    expect(when("not ($data.kind.n * 2)")).toBe(`R.eq(R.mul(R.get(DATA.kind, ["n"]), 2), 0)`);
    // as it was: a value that is not there, an equal, one of a list, words in words
    expect(when("not $data.kind.held")).toBe(`!R.truthy(R.get(DATA.kind, ["held"]))`);
    expect(when("not ($data.kind.kind == 'eq')")).toBe(`!R.eq(R.get(DATA.kind, ["kind"]), "eq")`);
    expect(when("not ($data.kind.kind in ['eq', 'tor'])")).toBe(`!R.isIn(R.get(DATA.kind, ["kind"]), ["eq", "tor"])`);
    expect(when("not ($data.kind.name contains 'x')")).toBe(`!R.contains(R.get(DATA.kind, ["name"]), "x")`);
    expect(when("not count($data.kinds)")).toBe(`!R.truthy(R.count(DATA.kinds))`);
  });
  test("so with a side missing neither a rule nor its not holds, and with both there exactly one does", () => {
    for (const missing of [null, undefined]) {
      expect([R.gt(missing, 25), R.le(missing, 25), R.lt(missing, 25), R.ge(missing, 25), R.gt(25, missing), R.le(25, missing)]).toEqual([false, false, false, false, false, false]);
      expect(R.eq(R.mul(missing, 2), 0)).toBe(false);
      expect(R.truthy(R.mul(missing, 2))).toBe(false);
    }
    for (const n of [0, 24, 25, 26]) { expect(R.gt(n, 25) !== R.le(n, 25)).toBe(true); expect(R.lt(n, 25) !== R.ge(n, 25)).toBe(true); expect(R.truthy(R.mul(n, 2)) !== R.eq(R.mul(n, 2), 0)).toBe(true); }
  });
});

group("item 4: words in arithmetic", () => {
  test("a number only as plain decimals", () => {
    expect(R.add("12", 1)).toBe(13);
    expect(R.add(" 7 ", "0.5")).toBe(7.5);
    expect(R.mul("-2.5", 2)).toBe(-5);
    for (const words of ["0x10", "1e3", "0b11", "0o7", "Infinity", "-Infinity", "NaN", "1,000", "12px", ".5", "5.", "+5", "", " ", "١٢"]) expect(`${JSON.stringify(words)} ${R.add(words, 1)}`).toBe(`${JSON.stringify(words)} null`);
    // numbers themselves are as they were
    expect(R.add(1e3, 0x10)).toBe(1016);
    expect(R.div(1, 3)).toBeCloseTo(0.3333, 4);
  });
});

group("item 5: a read whose address cannot be asked", () => {
  test("its line has no Try again; a read that failed any other way has one", () => {
    defineApp({ name: "k279", title: "K279", tagline: "t", site: "https://k279.invalid", logo: "/logo.svg", doors: [], pages: [{ path: "/", title: "Home", description: "Home.", index: true, card: "plain" }] } as unknown as Parameters<typeof defineApp>[0]);
    const failed = (why: ApiRead["why"]): ApiRead => ({ state: "failed", data: undefined, has: false, fresh: false, why, empty: false, retryIn: 0, again: () => {} });
    const line = (why: ApiRead["why"]) => renderToString(createElement(ApiLine, { read: failed(why), what: "the kind" }));
    expect(line({ code: "address" })).toContain("Could not read the kind: the address is not one this page may read.");
    expect(line({ code: "address" })).not.toContain("read-again");
    for (const why of [{ code: "status", status: 500 }, { code: "network" }, { code: "timeout" }, { code: "shape" }] as ApiRead["why"][]) expect(line(why)).toContain(`data-k="read-again"`);
  });
  test("the fault for a value in an address names what may stand there", () => {
    const said = fault("  - prose: x\n", "  more: { api: \"/api/v1/x/{$data.kind.n + 1}\" }\n");
    expect(said).toContain("a value in an api source's path is written, or is a parameter of the page's path ($param.id), a state of the page ($state.q) or a value of another source's data ($data.kind.family), and nothing else: no arithmetic, no formatter and no value of a row");
    expect(fault("  - prose: x\n", "  more: { api: /api/v1/x, query: { q: $item.id } }\n")).toContain("the query value \"q\" is written, or is a parameter");
  });
});
