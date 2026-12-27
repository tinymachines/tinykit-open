// What an app's factors page needed of the kit's Plot and did not find (its docs/LIVE.md, "The kit's charts", gaps 1
// to 6). The parts of it that are sums and not drawing, here so they are tested with no browser: a series' own colour
// and dash, a point's band, an axis of names that is never thinned, words beside a scatter's dots, and what a reading
// says of a band. components/Plot draws with them.

/** how a dashed line and a dotted one are drawn (stroke-dasharray) */
export const DASHES = { dash: "7 5", dot: "2 5" } as const;
export type Dash = keyof typeof DASHES;

/** A series' colour among the kit's: its own number when it says one (so "0.6B is the first colour on every chart"
 *  holds whatever order the series come in), else its place. There are `n` colours; a number past them comes round. */
export const colourAt = (own: number | undefined, place: number, n: number): number => ((Math.trunc(own ?? place) % n) + n) % n;

/** A point's band on the screen: the bar from its low to its high at x, with a cap at each end. Null when the point
 *  has no band, or it is not a number on the screen. */
export function bandPath(x: number, lo: number | undefined, hi: number | undefined, cap = 4): string | null {
  if (lo === undefined || hi === undefined || ![x, lo, hi].every(Number.isFinite)) return null;
  const f = (v: number) => v.toFixed(1);
  return `M${f(x)} ${f(lo)}V${f(hi)}M${f(x - cap)} ${f(lo)}H${f(x + cap)}M${f(x - cap)} ${f(hi)}H${f(x + cap)}`;
}

/** An axis of names: every name is written, none is thinned. Where they stand clear of each other they are written
 *  level; where they would meet they are slanted, and the axis is given the room that takes under it. xs: where each
 *  name's tick is; widths: how wide each name is written. gap: the least room between two level names. */
export function namesAxis(xs: number[], widths: number[], gap = 8, angle = 38): { slant: boolean; room: number; angle: number } {
  let meet = false;
  const at = xs.map((x, i) => ({ x, w: widths[i] ?? 0 })).sort((a, b) => a.x - b.x);
  for (let i = 1; i < at.length; i++) if (at[i]!.x - at[i]!.w / 2 - (at[i - 1]!.x + at[i - 1]!.w / 2) < gap) meet = true;
  if (!meet) return { slant: false, room: 0, angle: 0 };
  // a slanted name hangs down from its tick by its length times the sine of the angle (and its own height)
  const widest = Math.max(0, ...widths);
  return { slant: true, room: Math.ceil(widest * Math.sin((angle * Math.PI) / 180) + 6), angle };
}

export interface Box { x: number; y: number; w: number; h: number }
const meets = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** Words beside dots, each clear of every dot, of the words placed before it and of the plot's edges. A dot's words
 *  are tried to its right, to its left, above it and under it, in that order; one with no clear place is not written
 *  (it is still read on a press). dots: each dot's middle and how wide its words are. Gives each one's place (the
 *  left end of its baseline) or null. */
export function dotLabels(dots: { x: number; y: number; w: number }[], bounds: Box, r = 4, h = 13): ({ x: number; y: number } | null)[] {
  const taken: Box[] = dots.map((d) => ({ x: d.x - r, y: d.y - r, w: 2 * r, h: 2 * r })), out: ({ x: number; y: number } | null)[] = [];
  for (const d of dots) {
    const tries: Box[] = [
      { x: d.x + r + 3, y: d.y - h / 2, w: d.w, h },
      { x: d.x - r - 3 - d.w, y: d.y - h / 2, w: d.w, h },
      { x: d.x - d.w / 2, y: d.y - r - 2 - h, w: d.w, h },
      { x: d.x - d.w / 2, y: d.y + r + 2, w: d.w, h },
    ];
    const mine = taken[out.length]!;
    const spot = tries.find((b) => b.x >= bounds.x && b.x + b.w <= bounds.x + bounds.w && b.y >= bounds.y && b.y + b.h <= bounds.y + bounds.h && !taken.some((o) => o !== mine && meets(b, o)));
    if (spot) { taken.push(spot); out.push({ x: spot.x, y: spot.y + h - 3 }); } else out.push(null);
  }
  return out;
}

/** a value with its band, as a reading says it: by the pattern (the kit's "{v} ({lo} to {hi})"), or the value alone */
export const withBand = (v: string, lo: string | null, hi: string | null, pattern: string): string => (lo === null || hi === null ? v : pattern.replace("{v}", v).replace("{lo}", lo).replace("{hi}", hi));
