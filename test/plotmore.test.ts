// What the plot gained (lib/plotmore.ts), the sums of it: a series' own colour, a point's band, an axis of names,
// words beside dots, a reading of a band.
import { describe, expect, test } from "bun:test";
import { DASHES, bandPath, colourAt, dotLabels, namesAxis, withBand, type Box } from "../src/lib/plotmore.ts";

describe("a series' own colour", () => {
  test("its number when it says one, its place when it does not, round again past the last", () => {
    expect([0, 1, 2, 3, 4, 5].map((i) => colourAt(undefined, i, 4))).toEqual([0, 1, 2, 3, 0, 1]);
    expect([colourAt(2, 0, 4), colourAt(0, 3, 4), colourAt(5, 0, 4), colourAt(-1, 0, 4)]).toEqual([2, 0, 1, 3]);
  });
  test("a dashed line and a dotted one are two dashes", () => {
    expect(DASHES.dash).not.toBe(DASHES.dot);
    for (const d of Object.values(DASHES)) expect(d).toMatch(/^\d+ \d+$/);
  });
});

describe("a point's band", () => {
  test("a bar from its low to its high, with a cap at each end", () => {
    expect(bandPath(100, 80, 40)).toBe("M100.0 80.0V40.0M96.0 80.0H104.0M96.0 40.0H104.0");
    expect(bandPath(100, 80, 40, 6)).toContain("M94.0 80.0H106.0");
  });
  test("none for a point with no band, half of one, or one that is no number on the screen", () => {
    expect([bandPath(1, undefined, undefined), bandPath(1, 2, undefined), bandPath(1, undefined, 3), bandPath(NaN, 1, 2), bandPath(1, Infinity, 2)]).toEqual([null, null, null, null, null]);
  });
});

describe("an axis of names", () => {
  test("level where the names stand clear of each other", () => {
    expect(namesAxis([50, 150, 250], [40, 60, 40])).toEqual({ slant: false, room: 0, angle: 0 });
    expect(namesAxis([], [])).toEqual({ slant: false, room: 0, angle: 0 });
    expect(namesAxis([100], [300])).toEqual({ slant: false, room: 0, angle: 0 });
    expect(namesAxis([250, 50, 150], [40, 40, 40]).slant).toBe(false);   // in any order: it is where they stand that counts
  });
  test("slanted where two would meet, with room under the axis for the longest", () => {
    const a = namesAxis([50, 90, 130], [60, 60, 120]);
    expect([a.slant, a.angle]).toEqual([true, 38]);
    expect(a.room).toBe(Math.ceil(120 * Math.sin((38 * Math.PI) / 180) + 6));
    expect(namesAxis([130, 50, 90], [120, 60, 60]).slant).toBe(true);   // in any order
    expect(namesAxis([50, 118], [60, 60]).slant).toBe(false);           // 8 apart: clear
    expect(namesAxis([50, 117], [60, 60]).slant).toBe(true);            // 7 apart: they would meet
  });
});

describe("words beside dots", () => {
  const PLOT: Box = { x: 0, y: 0, w: 300, h: 200 };
  const meets = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const boxOf = (s: { x: number; y: number }, w: number): Box => ({ x: s.x, y: s.y - 10, w, h: 13 });
  test("to a dot's right when that is clear", () => {
    expect(dotLabels([{ x: 100, y: 100, w: 40 }], PLOT)).toEqual([{ x: 107, y: 103.5 }]);
  });
  test("to its left at the right edge, above it where both sides are taken, under it at the top", () => {
    const [edge] = dotLabels([{ x: 290, y: 100, w: 40 }], PLOT);
    expect(edge!.x).toBe(290 - 4 - 3 - 40);
    const row = dotLabels([{ x: 100, y: 100, w: 60 }, { x: 150, y: 100, w: 60 }, { x: 125, y: 100, w: 60 }], PLOT);
    expect(row.every(Boolean)).toBe(true);
    expect(row[2]!.y).toBeLessThan(100);
    const [top] = dotLabels([{ x: 150, y: 5, w: 280 }], PLOT);
    expect(top!.y).toBeGreaterThan(5);
  });
  test("no words are on a dot, on other words, or outside the plot; a dot with no clear place has none", () => {
    const dots = Array.from({ length: 14 }, (_, i) => ({ x: 20 + (i * 53) % 260, y: 20 + (i * 37) % 160, w: 30 + (i % 4) * 14 }));
    const spots = dotLabels(dots, PLOT), boxes = spots.map((s, i) => (s ? boxOf(s, dots[i]!.w) : null));
    expect(spots.filter(Boolean).length).toBeGreaterThan(8);
    boxes.forEach((b, i) => {
      if (!b) return;
      expect([i, b.x >= 0 && b.x + b.w <= 300 && b.y >= 0 && b.y + b.h <= 200]).toEqual([i, true]);
      dots.forEach((d, j) => { if (j !== i) expect([i, j, meets(b, { x: d.x - 4, y: d.y - 4, w: 8, h: 8 })]).toEqual([i, j, false]); });
      boxes.forEach((o, j) => { if (o && j > i) expect([i, j, meets(b, o)]).toEqual([i, j, false]); });
    });
    // crowded past any room: some have no place, and say so with null
    const crowd = dotLabels(Array.from({ length: 30 }, (_, i) => ({ x: 100 + (i % 6) * 9, y: 100 + Math.floor(i / 6) * 9, w: 80 })), PLOT);
    expect(crowd.some((s) => s === null)).toBe(true);
    expect(crowd).toHaveLength(30);
  });
});

describe("a reading of a band", () => {
  test("the value with its low and high, by the pattern; the value alone with no band", () => {
    expect(withBand("0.62", "0.55", "0.70", "{v} ({lo} to {hi})")).toBe("0.62 (0.55 to 0.70)");
    expect(withBand("0.62", "0.55", "0.70", "{v} (de {lo} a {hi})")).toBe("0.62 (de 0.55 a 0.70)");
    expect([withBand("0.62", null, "0.70", "{v} ({lo} to {hi})"), withBand("0.62", null, null, "x")]).toEqual(["0.62", "0.62"]);
  });
});
