// lib/fleet fitGrid: the pad's icons as large as the panel allows, with no scroll (shrink before another column)
import { expect, test } from "bun:test";
import { fitGrid } from "../src/lib/fleet";

const tallOf = (n: number, g: { cols: number; size: number }, gap: number, label: number, chrome: number) => { const rows = Math.ceil(n / g.cols); return rows * (g.size + chrome + label) + gap * (rows - 1); };

test("the full-screen pad on a phone: 24 apps keep the width's size, the 25th shrinks the icons and stays on the screen", () => {
  const w = 358, h = 804;
  expect(fitGrid(24, w, h, 14, 22, 120, 18)).toEqual({ cols: 4, size: 67 });
  const g = fitGrid(25, w, h, 14, 22, 120, 18);
  expect(g.cols).toBe(4);
  expect(g.size).toBeGreaterThanOrEqual(56);
  expect(tallOf(25, g, 14, 22, 18)).toBeLessThanOrEqual(h);
});

test("every count from 1 to 60 fits the height it was given wherever any size does", () => {
  for (let n = 1; n <= 60; n++) for (const [w, h, gap, label, max, chrome] of [[358, 804, 14, 22, 120, 18], [300, 420, 10, 20, 72, 12], [1200, 700, 14, 22, 120, 18]] as const) {
    const g = fitGrid(n, w, h, gap, label, max, chrome);
    expect(g.size).toBeLessThanOrEqual(max);
    // it runs past the height only where no number of columns holds icons of 36 px inside it (that pad scrolls)
    const any = Array.from({ length: n }, (_, i) => i + 1).some((cols) => Math.floor((w - gap * (cols - 1)) / cols) - 12 >= 36 && tallOf(n, { cols, size: 36 }, gap, label, chrome) <= h);
    if (any) expect(tallOf(n, g, gap, label, chrome)).toBeLessThanOrEqual(h);
    expect(g.cols * (g.size + 12) + gap * (g.cols - 1)).toBeLessThanOrEqual(w);
  }
});

test("where it fitted before, the answer is the same: the fewest columns at the width's size", () => {
  expect(fitGrid(8, 300, 420)).toEqual({ cols: 3, size: 72 });
  expect(fitGrid(1, 300, 420)).toEqual({ cols: 1, size: 72 });
});
