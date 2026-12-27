// K309, what needs no browser. Three fixes, each held here, and each test fails with its fix taken out (the
// take-outs' logs say which). The example's check holds the same in Chrome on the zoo's Pills specimen.
//
//   - WorldMap: a dot's size below zero (an earthquake's magnitude under 0) drew r="NaN" (an app's /dex/eq_mag_lt1,
//     An app's eq_mag_lt1 has 48 such rows). It is the smallest dot now.
//   - Pills: All's count is `total` when the page gives it: an item in two sources was counted twice.
//   - lib/addressfilter: a list's filter in the address, with an app's addresses as they are.
import { describe as group, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { WorldMap, type MapPoint } from "../src/components/WorldMap";
import { dotRadius, sizeTop } from "../src/lib/dotsize";
import { Pills } from "../src/components/Pills";
import { addressFilterHref, readAddressFilter, setAddressFilter } from "../src/lib/addressfilter";

const radii = (html: string) => [...html.matchAll(/<circle[^>]* r="([^"]*)"/g)].map((m) => m[1]);

group("WorldMap: a size below zero is the smallest dot, never NaN", () => {
  const pts: MapPoint[] = [
    { id: "a", lat: 38.8, lon: -122.8, size: 0.99, label: "M 0.99" },
    { id: "b", lat: 19.4, lon: -155.3, size: -1.37, label: "M -1.37" },
    { id: "c", lat: 61.2, lon: -150.0, size: -0.2, label: "M -0.2" },
    { id: "d", lat: 35.0, lon: -117.0, size: 0, label: "M 0" },
  ];
  test("no circle says r=\"NaN\", and the ones under zero are drawn at 2", () => {
    const rs = radii(renderToString(createElement(WorldMap, { points: pts, label: "Quakes" })));
    expect(rs.length).toBe(4);
    expect(rs.filter((r) => r === "NaN")).toEqual([]);
    expect(rs.sort()).toEqual(["2.0", "2.0", "2.0", "9.0"]);
  });
  test("the radius runs 2 to 9 by the square root of the share of the largest", () => {
    expect(dotRadius(-1.37, 1)).toBe(2);
    expect(dotRadius(Number.NaN, 1)).toBe(2);
    expect(dotRadius(4, 4)).toBe(9);
    expect(dotRadius(1, 4)).toBe(5.5);
    expect(sizeTop([{ size: -3 }, { size: 0.5 }])).toBe(1);
    expect(sizeTop([{ size: 7 }, { size: -9 }, {}])).toBe(7);
  });
});

group("Pills: All says total when the page gives it", () => {
  const items = [{ id: "chip", label: "chip-off-the-old-block", n: 3 }, { id: "general", label: "general", n: 2 }];
  const all = (html: string) => /aria-pressed="true"[^>]*>All<span class="n">([^<]*)</.exec(html)?.[1];
  const props = { items, picked: [], onToggle: () => {}, onClear: () => {}, label: "Projects" };
  test("an entry in both projects: four entries, and All says 4, not 5", () => {
    expect(all(renderToString(createElement(Pills, { ...props, total: 4 })))).toBe("4");
  });
  test("without total, All is the sum, as before (no app's row changes)", () => {
    expect(all(renderToString(createElement(Pills, props)))).toBe("5");
  });
  test("total 0 is said as 0, not the sum", () => {
    expect(all(renderToString(createElement(Pills, { ...props, total: 0 })))).toBe("0");
  });
});

group("lib/addressfilter: a list's filter in the address", () => {
  const keys = { pick: "project", words: "q" };
  test("reads Sesame's addresses: commas written plain or as %2C, blanks and repeats dropped", () => {
    expect(readAddressFilter("?project=chip-off-the-old-block&q=wheel", keys)).toEqual({ picked: ["chip-off-the-old-block"], q: "wheel" });
    expect(readAddressFilter("?project=a,b", keys)).toEqual({ picked: ["a", "b"], q: "" });
    expect(readAddressFilter("?project=a%2Cb&q=two+words", keys)).toEqual({ picked: ["a", "b"], q: "two words" });
    expect(readAddressFilter("?project=a,,b,a,%20&x=1", keys)).toEqual({ picked: ["a", "b"], q: "" });
    expect(readAddressFilter(new URLSearchParams(""), keys)).toEqual({ picked: [], q: "" });
  });
  test("writes what Sesame's useListQuery wrote: the other keys kept, an empty key taken out", () => {
    expect(addressFilterHref(["a", "b"], "w", keys, "/notebook")).toBe("/notebook?project=a%2Cb&q=w");
    expect(addressFilterHref([], "w", keys, "/notebook?project=a&view=list")).toBe("/notebook?view=list&q=w");
    expect(addressFilterHref([], "", keys, "/notebook?project=a&q=w")).toBe("/notebook");
  });
  test("a change replaces the address and keeps the scroll: no page of history a press or a letter", () => {
    const g = globalThis as unknown as Record<string, unknown>, was = { location: g.location, history: g.history, window: g.window };
    const said: string[] = [];
    const loc = { pathname: "/notebook", search: "?project=a", origin: "https://sesame.example", hash: "" };
    const put = (how: string) => (_s: unknown, _t: string, url: string) => { said.push(`${how} ${url}`); const i = url.indexOf("?"); loc.search = i < 0 ? "" : url.slice(i); };
    g.location = loc; g.history = { state: null, pushState: put("push"), replaceState: put("replace") };
    g.window = { dispatchEvent: () => { said.push("told"); return true; }, scrollTo: () => said.push("scrolled") };
    try {
      setAddressFilter(["a", "b"], "", keys);
      setAddressFilter(["a", "b"], "w", keys);
      setAddressFilter([], "", keys);
    } finally { Object.assign(g, was); }
    expect(said).toEqual(["replace /notebook?project=a%2Cb", "told", "replace /notebook?project=a%2Cb&q=w", "told", "replace /notebook", "told"]);
  });
  test("the keys default to ?pick= and ?q=", () => {
    expect(readAddressFilter("?pick=x&q=y")).toEqual({ picked: ["x"], q: "y" });
    expect(addressFilterHref(["x"], "", {}, "/list")).toBe("/list?pick=x");
  });
});
