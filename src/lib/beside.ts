// Where a small box goes beside a point it describes, inside a view (K1b: components/GeoMap's box opened over its own
// point whenever the point was near an edge, or the map was a phone's width). The box stands to the point's right
// where there is room, else to its left, else below it, else above it, `gap` px clear of a circle `r` about the
// point, and always wholly inside the view. Only where no side has room (a view barely larger than the box) does it
// go where it covers least. A plain function, so a test can hold it.
export interface Placed { left: number; top: number; side: "right" | "left" | "below" | "above" | "over" }

/** `others` (K1d: the box of the mock's Denali slot hid 5 of its 11 neighbouring points): the other points of
 *  the view, in the view's px. With them the box takes, of the places beside its point that are inside the view, the
 *  one that covers fewest of them: the four sides as before, then each side again with the box slid along it (level
 *  with the point's middle, and its far end). Between places that cover as few, the earlier wins, so a view with no
 *  other points is placed as it always was. */
export function placeBeside(point: readonly [number, number], box: { w: number; h: number }, view: { w: number; h: number }, r = 8, gap = 6, edge = 8, others: readonly (readonly [number, number])[] = []): Placed {
  const [px, py] = point, clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  const tops = [py - 20, py - box.h / 2, py - box.h + 20].map((v) => clamp(v, edge, view.h - box.h - edge));
  const lefts = [px - box.w / 2, px - 20, px - box.w + 20].map((v) => clamp(v, edge, view.w - box.w - edge));
  const round = (i: number): Placed[] => [
    { side: "right", left: px + r + gap, top: tops[i]! },
    { side: "left", left: px - r - gap - box.w, top: tops[i]! },
    { side: "below", left: lefts[i]!, top: py + r + gap },
    { side: "above", left: lefts[i]!, top: py - r - gap - box.h },
  ];
  const tries = round(0);
  const inside = (p: Placed) => p.left >= edge - 0.5 && p.top >= edge - 0.5 && p.left + box.w <= view.w - edge + 0.5 && p.top + box.h <= view.h - edge + 0.5;
  const fit = tries.find(inside);
  if (fit && !others.length) return fit;
  // how many of the other points a place would hide (a dot is a few px about its middle)
  const hides = (p: Placed) => others.filter(([x, y]) => x > p.left - 4 && x < p.left + box.w + 4 && y > p.top - 4 && y < p.top + box.h + 4).length;
  const fits = [...tries, ...round(1), ...round(2)].filter(inside);
  if (fits.length) { let best = fits[0]!, n = hides(best); for (const f of fits.slice(1)) { const k = hides(f); if (k < n) { best = f; n = k; } } return best; }
  // nowhere clear: inside the view, on the side with the most room
  const room = [view.w - px, px, view.h - py, py], most = room.indexOf(Math.max(...room)), t = tries[most]!;
  return { side: "over", left: clamp(t.left, edge, view.w - box.w - edge), top: clamp(t.top, edge, view.h - box.h - edge) };
}
