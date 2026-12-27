// A plot's scales: round linear ticks, whole time units for any span from minutes to decades, decades on a log scale,
// and a value's place on each.
import { describe, expect, test } from "bun:test";
import { labelEvery, linearTicks, logTicks, ms, niceRange, niceStep, place, timeTicks } from "../src/lib/plotscale";

describe("linear", () => {
  test("steps of 1, 2 or 5 times a power of ten; a range opened to round ends", () => {
    expect([niceStep(0.13), niceStep(3), niceStep(7), niceStep(18), niceStep(420)]).toEqual([0.2, 5, 10, 20, 500]);
    expect(niceRange(903.4, 1012.9)).toEqual([900, 1050]);
    expect(niceRange(5, 5)).toEqual([2.5, 7.5]);
    expect(linearTicks(0, 140, 5).map((t) => t.label)).toEqual(["0", "50", "100"]);
    expect(linearTicks(0, 1, 4).map((t) => Math.round(t.v * 1e9) / 1e9)).toEqual([0, 0.5, 1]);
    expect(linearTicks(900, 1050, 5).map((t) => t.label)).toEqual(["900", "950", "1,000", "1,050"]);
  });
});

describe("a value axis keeps three ticks or more (v0.3.264, K1b)", () => {
  test("linear: a narrow plot asks for two and the step goes down until there are three", () => {
    expect(linearTicks(2, 8, 2).map((t) => t.label)).toEqual(["2", "4", "6", "8"]);
    expect(linearTicks(2, 8, 2, undefined, 1).map((t) => t.label)).toEqual(["5"]);   // what it was: one
    for (const [lo, hi] of [[0, 1], [2, 8], [0, 140], [900, 1050], [-3, 3], [0.2, 0.9], [4.1, 4.9], [0, 7], [10, 1e6]] as const) for (const n of [1, 2, 3]) {
      const t = linearTicks(lo, hi, n);
      expect(`${lo}..${hi}, ${n} asked: ${t.length >= 3 && t.length <= 12 && t.every((x) => x.v >= lo - 1e-9 && x.v <= hi + 1e-9)}`).toBe(`${lo}..${hi}, ${n} asked: true`);
    }
    expect(linearTicks(5, 5, 2).length).toBeLessThan(3);   // a range with no width has no three ticks to give
  });
  test("log: under three powers of ten in the range, the 2s and 5s are written too", () => {
    const labels = (lo: number, hi: number) => logTicks(lo, hi).filter((x) => x.label).map((x) => x.label);
    expect(labels(1, 10)).toEqual(["1", "2", "5", "10"]);
    expect(labels(3, 40)).toEqual(["5", "10", "20"]);
    expect(labels(1, 100)).toEqual(["1", "10", "100"]);          // three already: as it was
    expect(labels(1, 10_000)).toEqual(["1", "10", "100", "1,000", "10,000"]);
    expect(logTicks(1, 10).filter((x) => x.major).map((x) => x.v)).toEqual([1, 10]);   // the gridlines' weights are as they were
  });
});

describe("log", () => {
  test("each decade, with 2 and 5 between under five decades; none for a range that is not positive", () => {
    const t = logTicks(1, 1000);
    expect(t.filter((x) => x.major).map((x) => x.label)).toEqual(["1", "10", "100", "1,000"]);
    expect(t.map((x) => x.v)).toEqual([1, 2, 5, 10, 20, 50, 100, 200, 500, 1000]);
    expect(logTicks(1e-2, 1e6).map((x) => x.v)).toEqual([0.01, 0.1, 1, 10, 100, 1000, 1e4, 1e5, 1e6]);
    expect(logTicks(0, 10)).toEqual([]);
    expect(place("log", 100, 1, 10_000)).toBeCloseTo(0.5);
  });
  // Ten thousand read "1e4" beside "1,000" on the earthquakes page's slots by magnitude
  test("one number style along an axis: whole numbers, or powers of ten for every label, never both", () => {
    const labels = (lo: number, hi: number) => logTicks(lo, hi).filter((x) => x.major).map((x) => x.label);
    expect(labels(1, 10_000)).toEqual(["1", "10", "100", "1,000", "10,000"]);
    expect(labels(0.001, 1_000_000)).toEqual(["0.001", "0.01", "0.1", "1", "10", "100", "1,000", "10,000", "100,000", "1,000,000"]);
    expect(labels(1, 1e9)).toEqual(["1e0", "1e1", "1e2", "1e3", "1e4", "1e5", "1e6", "1e7", "1e8", "1e9"]);
    expect(labels(1e-9, 1)).toEqual(["1e-9", "1e-8", "1e-7", "1e-6", "1e-5", "1e-4", "1e-3", "1e-2", "1e-1", "1e0"]);
    for (const [lo, hi] of [[1, 10], [1, 1e4], [3, 4e4], [1e-3, 1e5], [1, 1e7], [1e-8, 1e2], [2e-7, 5e8]] as const) {
      const l = labels(lo, hi), sci = l.filter((x) => /^1e-?\d+$/.test(x)).length;
      expect(sci === 0 || sci === l.length).toBe(true);
    }
    expect(labels(1, 1e9).length).toBe(10);
    expect(logTicks(1, 1e5, (v) => `${v} m`).filter((x) => x.major).map((x) => x.label)).toContain("10000 m");   // the page's own words stand
  });
});

describe("time", () => {
  const D = 86_400_000;
  test("a few hours: on whole hours, midnight said as the day", () => {
    const lo = Date.UTC(2026, 10, 7, 18), hi = lo + 12 * 3_600_000;
    const t = timeTicks(lo, hi, 6);
    expect(t.every((x) => x.v % 3_600_000 === 0)).toBe(true);
    expect(t.find((x) => x.v === Date.UTC(2026, 10, 8))?.label).toBe("Nov 8");
    expect(t[0]!.label).toMatch(/^\d\d:00$/);
  });
  test("a fortnight: on days; a year: on months; decades: on years", () => {
    const lo = Date.UTC(2013, 10, 1);
    expect(timeTicks(lo, lo + 14 * D, 6).every((x) => x.v % D === 0)).toBe(true);
    const m = timeTicks(Date.UTC(2025, 0, 15), Date.UTC(2026, 0, 15), 6);
    expect(m.every((x) => new Date(x.v).getUTCDate() === 1)).toBe(true);
    expect(m.map((x) => x.label)).toContain("Jan 2026");
    const y = timeTicks(Date.UTC(1945, 5, 1), Date.UTC(2020, 0, 1), 8);
    expect(y.map((x) => x.label)).toEqual(["1950", "1960", "1970", "1980", "1990", "2000", "2010", "2020"]);
  });
  // Katrina's plot on a phone asked for two ticks and got one, "Aug 25"
  test("never fewer than three ticks where a narrow plot asks for two: the unit steps down until there are", () => {
    const H = 3_600_000;
    const katrina = timeTicks(Date.UTC(2005, 7, 23, 18), Date.UTC(2005, 7, 31, 6), 2);
    expect(katrina.length).toBeGreaterThanOrEqual(3);
    expect(katrina.every((x) => x.v % D === 0)).toBe(true);
    expect(katrina.map((x) => x.label)).toEqual(["Aug 25", "Aug 27", "Aug 29", "Aug 31"]);
    const spans: [string, number, number][] = [
      ["40 minutes", Date.UTC(2026, 0, 1, 10, 7), Date.UTC(2026, 0, 1, 10, 47)], ["5 hours", Date.UTC(2026, 0, 1, 10, 7), Date.UTC(2026, 0, 1, 15, 7)],
      ["a day and a half", Date.UTC(2026, 0, 1, 10), Date.UTC(2026, 0, 2, 22)], ["9 days", Date.UTC(2026, 0, 3), Date.UTC(2026, 0, 12)],
      ["3 weeks", Date.UTC(2026, 0, 3), Date.UTC(2026, 0, 24)], ["10 weeks", Date.UTC(2026, 0, 20), Date.UTC(2026, 3, 1)],
      ["7 months", Date.UTC(2026, 0, 20), Date.UTC(2026, 7, 20)], ["2 years", Date.UTC(2024, 5, 1), Date.UTC(2026, 5, 1)],
      ["5 years", Date.UTC(2021, 2, 1), Date.UTC(2026, 2, 1)], ["30 years", Date.UTC(1996, 2, 1), Date.UTC(2026, 2, 1)], ["48 years", Date.UTC(1945, 0, 1), Date.UTC(1992, 11, 31)],
    ];
    for (const [name, lo, hi] of spans) for (const n of [1, 2, 3]) {
      const t = timeTicks(lo, hi, n);
      expect(`${name}, ${n} asked: ${t.length >= 3 && t.length <= 12 && t.every((x) => x.v >= lo && x.v <= hi) && t.every((x, i) => !i || x.v > t[i - 1]!.v)}`).toBe(`${name}, ${n} asked: true`);
    }
    expect(timeTicks(Date.UTC(2005, 7, 23, 18), Date.UTC(2005, 7, 31, 6), 2, "en", "UTC", 1).map((x) => x.label)).toEqual(["Aug 25"]);   // what it was
    expect(timeTicks(0, 3 * H, 6).length).toBeGreaterThanOrEqual(3);
  });
  test("labels thinned to fit, never to fewer than three", () => {
    expect(labelEvery(4, 60, 44)).toBe(1);    // room for each
    expect(labelEvery(9, 26, 44)).toBe(2);    // every other one
    expect(labelEvery(9, 12, 60)).toBe(4);    // 0, 4, 8: three still written
    expect(labelEvery(5, 10, 60)).toBe(2);    // 0, 2, 4
    expect(labelEvery(3, 10, 60)).toBe(1);    // three ticks: all three
    expect(labelEvery(2, 10, 60)).toBe(1);
  });
  test("the language's own month names", () => {
    expect(timeTicks(Date.UTC(2025, 0, 15), Date.UTC(2026, 0, 15), 6, "es").map((x) => x.label)).toContain("ene 2026");
  });
  test("a moment from a number, an ISO string or a Date", () => {
    expect([ms(5), ms("2013-11-07T20:40:00Z"), ms(new Date(7))]).toEqual([5, Date.UTC(2013, 10, 7, 20, 40), 7]);
  });
});
