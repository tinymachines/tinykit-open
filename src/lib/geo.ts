// The zooming map's geometry, with no DOM so a test can hold it: the kit's .geo files (Natural Earth, public domain,
// simplified and packed by the kit: rings or lines as zigzag varint deltas of quantized degrees, or places with a
// name, a rank and a population), and the orthographic view the map draws them in: a globe turned to a centre and
// scaled, from the whole Earth to a county.

export type Pt = [number, number];
/** a ring or a line in degrees, and its box (west, south, east, north) */
export interface Shape { pts: Float64Array; box: [number, number, number, number] }
export interface Place { name: string; lon: number; lat: number; rank: number; pop: number }
export interface GeoFile { kind: "rings" | "lines"; shapes: Shape[] }

const MAGIC = "KGEO1";

function reader(buf: Uint8Array) {
  let i = 0;
  const varint = () => { let n = 0, s = 0, b = 0; do { b = buf[i++]!; n += (b & 0x7f) * 2 ** s; s += 7; } while (b & 0x80); return n; };
  const zz = () => { const n = varint(); return n % 2 ? -(n + 1) / 2 : n / 2; };
  return { varint, zz, byte: () => buf[i++]!, bytes: (n: number) => { const b = buf.subarray(i, i + n); i += n; return b; }, at: () => i };
}

/** a .geo file of rings or lines */
export function decodeShapes(buf: Uint8Array): GeoFile {
  if (new TextDecoder().decode(buf.subarray(0, 5)) !== MAGIC) throw new Error("not a kit .geo file");
  const r = reader(buf.subarray(5));
  const kind = r.byte(), q = r.varint(), n = r.varint();
  if (kind !== 1 && kind !== 2) throw new Error("not a file of rings or lines");
  const shapes: Shape[] = [];
  for (let f = 0; f < n; f++) {
    const m = r.varint(), pts = new Float64Array(m * 2);
    let x = 0, y = 0, w = Infinity, s = Infinity, e = -Infinity, nn = -Infinity;
    for (let j = 0; j < m; j++) {
      x += r.zz(); y += r.zz();
      const lon = x / q, lat = y / q;
      pts[j * 2] = lon; pts[j * 2 + 1] = lat;
      if (lon < w) w = lon; if (lon > e) e = lon; if (lat < s) s = lat; if (lat > nn) nn = lat;
    }
    shapes.push({ pts, box: [w, s, e, nn] });
  }
  return { kind: kind === 1 ? "rings" : "lines", shapes };
}

/** a .geo file of places, most prominent first (rank 0 the largest cities) */
export function decodePlaces(buf: Uint8Array): Place[] {
  if (new TextDecoder().decode(buf.subarray(0, 5)) !== MAGIC) throw new Error("not a kit .geo file");
  const r = reader(buf.subarray(5));
  if (r.byte() !== 3) throw new Error("not a file of places");
  const q = r.varint(), n = r.varint(), td = new TextDecoder();
  const out: Place[] = [];
  for (let k = 0; k < n; k++) {
    const name = td.decode(r.bytes(r.varint()));
    const lon = r.zz() / q, lat = r.zz() / q, rank = r.byte(), pop = r.varint() * 1000;
    out.push({ name, lon, lat, rank, pop });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------- the view
const RAD = Math.PI / 180;
/** where the map looks: its centre in degrees and its scale, pixels for the Earth's radius */
export interface View { lon: number; lat: number; k: number }

export interface Projector {
  /** [x, y] from the map's centre, and whether the point is on the near side */
  at(lon: number, lat: number): [number, number, boolean];
  /** the lon, lat under a point from the map's centre, or null off the globe */
  back(x: number, y: number): Pt | null;
  /** the angular radius (degrees) the view reaches, for culling */
  reach: number;
  /** the view's centre */
  lon: number;
  lat: number;
}

export function projector(v: View, w: number, h: number): Projector {
  const l0 = v.lon * RAD, p0 = v.lat * RAD, sp0 = Math.sin(p0), cp0 = Math.cos(p0), k = v.k;
  const half = Math.hypot(w, h) / 2;
  return {
    at(lon, lat) {
      const l = lon * RAD - l0, p = lat * RAD, cp = Math.cos(p), sp = Math.sin(p), cl = Math.cos(l);
      const cosc = sp0 * sp + cp0 * cp * cl;
      return [k * cp * Math.sin(l), -k * (cp0 * sp - sp0 * cp * cl), cosc > 0];
    },
    back(x, y) {
      const rho = Math.hypot(x, y);
      if (rho > k) return null;
      if (rho < 1e-9) return [v.lon, v.lat];
      const c = Math.asin(rho / k), sc = Math.sin(c), cc = Math.cos(c), Y = -y;
      const lat = Math.asin(cc * sp0 + (Y * sc * cp0) / rho) / RAD;
      const lon = (l0 + Math.atan2(x * sc, rho * cp0 * cc - Y * sp0 * sc)) / RAD;
      return [((lon + 540) % 360) - 180, lat];
    },
    reach: half >= k ? 90 : Math.asin(half / k) / RAD,
    lon: v.lon, lat: v.lat,
  };
}

/** whether a shape's box may meet the view (centre lon, lat and its reach in degrees) */
export function mayShow(box: [number, number, number, number], v: View, reach: number): boolean {
  if (reach >= 89) return true;
  const [w, s, e, n] = box;
  if (n < v.lat - reach || s > v.lat + reach) return false;
  const near = Math.min(85, Math.abs(v.lat) + reach);
  const span = reach / Math.max(0.05, Math.cos(near * RAD));
  if (span >= 180) return true;
  const d = (a: number) => Math.abs((((a - v.lon) % 360) + 540) % 360 - 180);
  // the box across the centre's meridian, or an edge within reach
  if (e - w >= 180) return true;
  const inBox = ((((v.lon - w) % 360) + 360) % 360) <= ((((e - w) % 360) + 360) % 360);
  return inBox || d(w) <= span || d(e) <= span;
}

const toV = (lon: number, lat: number): [number, number, number] => { const l = lon * RAD, p = lat * RAD, c = Math.cos(p); return [c * Math.cos(l), c * Math.sin(l), Math.sin(p)]; };
/** points along the great circle from one place to the next, at most `step` degrees apart (the ends left out) */
function between(l1: number, p1: number, l2: number, p2: number, step: number): [number, number][] {
  const a = toV(l1, p1), b = toV(l2, p2), dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])), w = Math.acos(dot);
  const n = Math.floor(w / (step * RAD));
  if (n < 1 || w < 1e-9 || Math.abs(Math.PI - w) < 1e-6) return [];
  const out: [number, number][] = [], sw = Math.sin(w);
  for (let i = 1; i <= n; i++) {
    const t = i / (n + 1), fa = Math.sin((1 - t) * w) / sw, fb = Math.sin(t * w) / sw;
    const x = fa * a[0] + fb * b[0], y = fa * a[1] + fb * b[1], z = fa * a[2] + fb * b[2];
    out.push([Math.atan2(y, x) / RAD, Math.atan2(z, Math.hypot(x, y)) / RAD]);
  }
  return out;
}

/** a shape's points on screen (from the map's centre): a ring's points behind the globe put on its edge, so its fill
 *  stops there; a line cut where it goes behind. Each returned run is drawn as one path.
 *
 * an edge that runs behind is followed along its great circle in steps of 2 degrees, and two points in a row
 *  on the globe's edge are joined round it, never straight across the view, so a ring that goes round behind (near
 *  the point opposite the centre, where a direction turns fast) fills only what it holds. */
export function project(sh: Shape, pr: Projector, k: number, ring: boolean): number[][] {
  const runs: number[][] = [];
  let run: number[] = [], any = false, edge: number | null = null, was: [number, number, number] | null = null;
  const n = sh.pts.length / 2, c = toV(pr.lon, pr.lat);
  const put = (lon: number, lat: number) => {
    const [x, y, ok] = pr.at(lon, lat);
    if (ok) { run.push(x, y); any = true; edge = null; return; }
    if (!ring) { if (run.length >= 4) runs.push(run); run = []; return; }
    const a = Math.atan2(y, x), here = toV(lon, lat);
    if (edge !== null && was) {
      let d = a - edge;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      // which way round: a turn about the view's axis (right-handed, seen from outside) is a turn the other way on a
      // screen whose y runs down; near the point opposite the centre a step's short way round may be the wrong way
      const det = c[0] * (was[1] * here[2] - was[2] * here[1]) - c[1] * (was[0] * here[2] - was[2] * here[0]) + c[2] * (was[0] * here[1] - was[1] * here[0]);
      if (Math.abs(det) > 1e-9 && Math.abs(d) > 1e-9 && Math.sign(d) === Math.sign(det)) d = d - Math.sign(d) * 2 * Math.PI;
      const steps = Math.floor(Math.abs(d) / 0.08);
      for (let s = 1; s <= steps; s++) { const t = edge + (d * s) / (steps + 1); run.push(Math.cos(t) * k, Math.sin(t) * k); }
    }
    run.push(Math.cos(a) * k, Math.sin(a) * k);
    edge = a; was = here;
  };
  // a ring is begun at a point in view and closed back to it, so its closing edge too is followed round behind, never
  // drawn straight across from one side of the globe's edge to the other
  let from = 0;
  if (ring) { from = -1; for (let i = 0; i < n; i++) if (pr.at(sh.pts[i * 2]!, sh.pts[i * 2 + 1]!)[2]) { from = i; break; } if (from < 0) return []; }
  const closed = ring && n > 1 && sh.pts[0] === sh.pts[(n - 1) * 2] && sh.pts[1] === sh.pts[(n - 1) * 2 + 1];
  const m = ring ? (closed ? n - 1 : n) : n;
  let pl = 0, pp = 0, pok = true;
  for (let s = 0; s <= (ring ? m : m - 1); s++) {
    const i = ring ? (from + s) % m : s;
    const lon = sh.pts[i * 2]!, lat = sh.pts[i * 2 + 1]!, ok = pr.at(lon, lat)[2];
    // a ring's edge that is or goes behind: followed along its great circle
    if (ring && s > 0 && (!ok || !pok)) for (const [l, p] of between(pl, pp, lon, lat, 2)) put(l, p);
    put(lon, lat);
    pl = lon; pp = lat; pok = ok;
  }
  if (run.length >= (ring ? 6 : 4) && (any || !ring)) runs.push(run);
  if (ring && runs.length) {
    // a ring that holds the point opposite the centre goes all the way round the edge behind, and its path then holds
    // the centre too: where that is not so on the globe (the centre is not in the ring), a full circle round the edge
    // turns the view's inside out again under the map's even-odd fill
    const onGlobe = within(sh.pts, ((pr.lon + 540) % 360) - 180, pr.lat), drawn = holds(runs[0]!, 0, 0);
    if (onGlobe !== drawn) runs.push(Array.from({ length: 360 }, (_, i) => (i % 2 ? Math.sin : Math.cos)((Math.floor(i / 2) / 180) * 2 * Math.PI) * k));
  }
  return ring && !any ? [] : runs;
}

/** is a place inside a ring of [lon, lat] (Natural Earth's: cut at the date line, Antarctica closed along the pole) */
export function within(pts: Float64Array, lon: number, lat: number): boolean {
  let c = false;
  for (let i = 0, n = pts.length / 2, j = n - 1; i < n; j = i++) {
    const xi = pts[i * 2]!, yi = pts[i * 2 + 1]!, xj = pts[j * 2]!, yj = pts[j * 2 + 1]!;
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
/** is a point inside a path of x, y pairs (even-odd) */
function holds(run: number[], x: number, y: number): boolean {
  let c = false;
  for (let i = 0, j = run.length - 2; i < run.length; j = i, i += 2) {
    const xi = run[i]!, yi = run[i + 1]!, xj = run[j]!, yj = run[j + 1]!;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** the scale that shows the whole Earth in a box (its radius under half the smaller side) */
export const wholeEarth = (w: number, h: number) => Math.max(40, Math.min(w, h) * 0.46);
/** the most a map zooms: about a county across a phone */
export const MAX_K = 160_000;

/** What a map holds, said to a screen reader: its points counted, one point as one, and its tracks with
 *  their fixes, which were said as "0 points". */
export function saidOf(t: (key: string, vars?: Record<string, string | number>) => string, points: number, tracks: number, fixes: number): string {
  if (!tracks) return points === 1 ? t("kit.geo.saidOne") : t("kit.geo.said", { n: points });
  if (!points) return tracks === 1 ? t("kit.geo.saidTrack", { n: fixes }) : t("kit.geo.saidTracks", { tracks, n: fixes });
  return t("kit.geo.saidBoth", { n: points, tracks });
}

/** the angle from its middle a map fitted to one place shows, each way: about 550 km, a region and not a street */
export const FIT_ONE = 5 * RAD;
/** the least a map fitted to several places shows, each way: about 55 km, a town and what is round it */
export const FIT_LEAST = 0.5 * RAD;
/** the share of its places a fitted map's zoom is set by, the nearest to its middle: with 50 places or more, the
 *  farthest 2 in 100 do not set it (with fewer, 98 in 100 is every one of them) */
export const FIT_SHARE = 0.98;
/** The view that shows a set of places (a map that opens on its points, GeoMap's `fit`): centred on the
 *  middle of them, and as close as still shows them all with room round them. One place alone opens on a region
 *  about it. Null where there is none, or where they lie all round the Earth and no one side shows them: the map's
 *  own centre and zoom stand then. The middle is worked out on the globe, so places either side of the date line
 *  are centred on it and not on the far side of the Earth. */
export function fitView(places: readonly { lon: number; lat: number }[], w: number, h: number): View | null {
  let x = 0, y = 0, z = 0, n = 0;
  for (const p of places) {
    if (!Number.isFinite(p.lon) || !Number.isFinite(p.lat) || Math.abs(p.lat) > 90) continue;
    const l = p.lon * RAD, f = p.lat * RAD, c = Math.cos(f);
    x += c * Math.cos(l); y += c * Math.sin(l); z += Math.sin(f); n++;
  }
  if (!n) return null;
  const len = Math.hypot(x, y, z);
  if (len / n < 0.05) return null;
  const lon = Math.atan2(y, x) / RAD, lat = Math.asin(Math.max(-1, Math.min(1, z / len))) / RAD;
  // the angle from the middle to each of them
  const cx = x / len, cy = y / len, cz = z / len;
  const away = new Float64Array(n);
  let i = 0;
  for (const p of places) {
    if (!Number.isFinite(p.lon) || !Number.isFinite(p.lat) || Math.abs(p.lat) > 90) continue;
    const l = p.lon * RAD, f = p.lat * RAD, c = Math.cos(f);
    away[i++] = Math.acos(Math.max(-1, Math.min(1, c * Math.cos(l) * cx + c * Math.sin(l) * cy + Math.sin(f) * cz)));
  }
  away.sort();
  // The farthest sets the zoom; among many, the farthest of the nearest 98 in 100, so that a few far away do not:
  // 50,000 tornadoes over the United States with a handful in Alaska and Hawaii opened on the whole Earth. Those few
  // are still on the map, a zoom out away.
  const reach = away[Math.ceil(n * FIT_SHARE) - 1]!;
  // and never closer than a region for one place (one pin opened at forty times the whole Earth, with no place name
  // near it to say where that was), or than a town for several
  const far = reach < 1e-6 ? FIT_ONE : Math.max(reach, FIT_LEAST);
  const whole = wholeEarth(w, h), side = Math.min(w, h);
  const k = far > 70 * RAD ? whole : Math.min(MAX_K, whole * 400, Math.max(whole, (side * 0.4) / Math.sin(far)));
  return { lon: Math.round(lon * 1e6) / 1e6, lat: Math.round(lat * 1e6) / 1e6, k };
}

const hex = (h: string): [number, number, number] => { const m = /^#?([0-9a-f]{6})$/i.exec(h.trim()); const n = m ? parseInt(m[1]!, 16) : 0x777777; return [n >> 16, (n >> 8) & 255, n & 255]; };
/** a value's colour on a map's scale: the theme's teal, ochre and warning red, in turn */
export function rampAt(stops: string[], t: number): string {
  const c = stops.map(hex), x = Math.max(0, Math.min(1, t)) * (c.length - 1), i = Math.min(c.length - 2, Math.floor(x)), f = x - i;
  const [a, b] = [c[i]!, c[i + 1]!];
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * f)}, ${Math.round(a[1] + (b[1] - a[1]) * f)}, ${Math.round(a[2] + (b[2] - a[2]) * f)})`;
}
