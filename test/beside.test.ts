// Where a box goes beside the point it describes (lib/beside.ts, K1b): never over the point while any side has room,
// and always inside the view. components/GeoMap places a point's box with it.
import { expect, test } from "bun:test";
import { placeBeside } from "../src/lib/beside";

const covers = (p: { left: number; top: number }, box: { w: number; h: number }, pt: readonly [number, number], r = 8) =>
  pt[0] + r > p.left && pt[0] - r < p.left + box.w && pt[1] + r > p.top && pt[1] - r < p.top + box.h;
const inside = (p: { left: number; top: number }, box: { w: number; h: number }, view: { w: number; h: number }) => p.left >= 0 && p.top >= 0 && p.left + box.w <= view.w && p.top + box.h <= view.h;

test("to the point's right where there is room; to its left by an edge; below or above on a phone", () => {
  const box = { w: 210, h: 90 };
  expect(placeBeside([200, 150], box, { w: 900, h: 420 })).toEqual({ side: "right", left: 214, top: 130 });
  expect(placeBeside([850, 150], box, { w: 900, h: 420 })).toEqual({ side: "left", left: 626, top: 130 });
  // a phone's map, 318 wide, the point at its middle: no room on either side of it, so the box goes below
  expect(placeBeside([159, 150], box, { w: 318, h: 300 })).toEqual({ side: "below", left: 54, top: 164 });
  expect(placeBeside([159, 250], box, { w: 318, h: 300 })).toEqual({ side: "above", left: 54, top: 146 });
  // as it was placed (12px right of the point, held inside the view): over the point on that phone
  const was = { left: Math.min(318 - 220, Math.max(8, 159 + 12)), top: Math.min(300 - 90, Math.max(8, 150 - 20)) };
  expect(covers(was, box, [159, 150])).toBe(true);
});

test("anywhere in any view with room on a side: inside the view and clear of the point", () => {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 2000; k++) {
    const view = { w: 300 + Math.floor(rnd() * 900), h: 300 + Math.floor(rnd() * 400) }, box = { w: 120 + Math.floor(rnd() * 100), h: 48 + Math.floor(rnd() * 80) };
    const pt = [rnd() * view.w, rnd() * view.h] as const;
    const p = placeBeside(pt, box, view);
    expect(inside(p, box, view)).toBe(true);
    if (p.side !== "over") expect(covers(p, box, pt)).toBe(false);
    else expect(Math.max(view.w - pt[0], pt[0]) < box.w + 22 && Math.max(view.h - pt[1], pt[1]) < box.h + 22).toBe(true);   // only when no side has room
  }
});

test("a view barely larger than the box: inside it, on the side with the most room", () => {
  const p = placeBeside([100, 60], { w: 210, h: 90 }, { w: 240, h: 120 });
  expect(p.side).toBe("over");
  expect(inside(p, { w: 210, h: 90 }, { w: 240, h: 120 })).toBe(true);
});

// The box of the mock's Denali slot hid 5 of its 11 neighbouring points
test("with the view's other points, the box takes the place beside its point that hides fewest of them", () => {
  const box = { w: 210, h: 83 }, view = { w: 900, h: 420 }, pt = [450, 200] as const;
  const hidden = (p: { left: number; top: number }, others: readonly (readonly [number, number])[]) => others.filter(([x, y]) => x > p.left && x < p.left + box.w && y > p.top && y < p.top + box.h).length;
  // none given: as it always was
  expect(placeBeside(pt, box, view)).toEqual({ side: "right", left: 464, top: 180 });
  expect(placeBeside(pt, box, view, 8, 6, 8, [])).toEqual({ side: "right", left: 464, top: 180 });
  // points to the east, where it would open: the west, which hides none
  const east: [number, number][] = [[500, 190], [560, 210], [620, 230], [520, 250]];
  const west = placeBeside(pt, box, view, 8, 6, 8, east);
  expect(west).toEqual({ side: "left", left: 226, top: 180 });
  expect(hidden(west, east)).toBe(0);
  // points east and west: below, or above
  const both: [number, number][] = [...east, [400, 190], [330, 220], [280, 240]];
  const below = placeBeside(pt, box, view, 8, 6, 8, both);
  expect(["below", "above"]).toContain(below.side);
  expect(hidden(below, both)).toBe(0);
  // a point on every side: the place that hides fewest, and never more than the first place would
  const ring: [number, number][] = [...both, [450, 260], [470, 290], [450, 140], [430, 120], [450, 100]];
  const least = placeBeside(pt, box, view, 8, 6, 8, ring);
  expect(hidden(least, ring)).toBeLessThanOrEqual(hidden({ left: 464, top: 180 }, ring));
  // between places that hide as few, the earlier wins: one point far away changes nothing
  expect(placeBeside(pt, box, view, 8, 6, 8, [[40, 40]])).toEqual({ side: "right", left: 464, top: 180 });
  // and it is still inside the view, clear of its own point
  for (const others of [east, both, ring]) { const p = placeBeside(pt, box, view, 8, 6, 8, others); expect(p.left >= 8 && p.top >= 8 && p.left + box.w <= view.w - 8 && p.top + box.h <= view.h - 8).toBe(true); expect(pt[0] > p.left - 6 && pt[0] < p.left + box.w + 6 && pt[1] > p.top - 6 && pt[1] < p.top + box.h + 6).toBe(false); }
});
