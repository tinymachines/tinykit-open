// A map that turns and zooms: the Earth as a globe on a canvas, dragged to turn it (or, close in, to pan), zoomed
// from the whole Earth to a county with a pinch, the wheel once the map has the focus, the + and − buttons or the
// keys; coasts, lakes, borders, states and place names from Natural Earth (public domain), bundled with the kit and
// read only as far as the view needs (1:50m out, 1:10m close in: lib/geo.ts), so nothing comes from another host and
// the map works offline once seen. Points are dots in the kit's tones; a press on one says what it is in a box beside
// it (its label, a line, a link) and calls onPick.
//
//   <GeoMap label="Earthquakes this week" points={quakes.map((q) => ({ id: q.id, lon: q.lon, lat: q.lat, label: `M${q.mag} ${q.place}`, href: `/dex/eq/${q.id}` }))}
//           center={[142.4, 38.3]} zoom={6} />
//
// For keys and screen readers each point is also a button in a list under the map (folded), which centres the map on it
// and opens its box.
//
// `many`: tens of thousands of points at once (every located slot of a kind:
// 22,202 earthquakes). While more of them are in view than can be told apart they are drawn as density, cells of
// --series1 deeper where more fall, and a press on a cell zooms in about it; close in, where they can be told apart,
// each is a dot and a press says what it is, as a point does. They are not in the list (there are too many): the map's
// words say how many, and the page's own table or pages give them one by one.
//
// `lines` and `areas`: a track drawn through its fixes, each stretch coloured by
// its strength on the map's scale (the theme's teal to ochre to its warning red, said under the map with its ends), the
// fixes dots on it; and areas (a warning polygon, a swath) filled faintly in a tone with their edge. A press on a fix
// says its words and value, a press inside an area its name, as a point does; the colour is never the only sign. Drawn in the theme's map tokens (--map-sea, --map-land, --map-line), its words in
// the page's face with a halo of the panels' colour.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { placeBeside } from "../lib/beside";
import { useCopy } from "../lib/copy";
import { fairAddress, inSite } from "../lib/insite";
import { decodePlaces, decodeShapes, fitView, mayShow, MAX_K, project, projector, rampAt, saidOf, wholeEarth, type GeoFile, type Place, type View } from "../lib/geo";
import { navigate } from "../lib/router";
import { useTheme } from "../lib/theme";
import { outsideHost, relFor } from "../lib/addressrule";
import { OutsideEnd } from "./OutsideEnd";

export interface GeoPoint { id: string; lon: number; lat: number; label: string; sub?: string; href?: string; tone?: "blue" | "ochre" | "teal" | "deep" | "grey"; r?: number }
/** a fix on a track: where, its value on the map's scale, and its words for a press ("12 Aug 18:00, 85 kt") */
export interface GeoFix { lon: number; lat: number; v?: number; label?: string }
export interface GeoLine { id: string; label: string; fixes: GeoFix[] }
export interface GeoArea { id: string; label: string; sub?: string; rings: [number, number][][]; tone?: "blue" | "ochre" | "teal" | "deep" | "grey" | "alert" }
/** the scale a track's values are coloured on: its ends, its unit and its name */
export interface GeoScale { min: number; max: number; unit?: string; label: string }
/** the most single dots drawn before the map draws density instead */
export const DOTS = 2500;
/** a density cell's side, in pixels */
export const CELL = 10;

// the base layers by level, each fetched once from the kit's own files (bundled as assets: never another host)
const FILES = {
  "land-50": new URL("../data/geo/land-50.geo", import.meta.url).href, "land-10": new URL("../data/geo/land-10.geo", import.meta.url).href,
  "lakes-50": new URL("../data/geo/lakes-50.geo", import.meta.url).href, "lakes-10": new URL("../data/geo/lakes-10.geo", import.meta.url).href,
  "borders-50": new URL("../data/geo/borders-50.geo", import.meta.url).href, "borders-10": new URL("../data/geo/borders-10.geo", import.meta.url).href,
  "states-50": new URL("../data/geo/states-50.geo", import.meta.url).href, "states-10": new URL("../data/geo/states-10.geo", import.meta.url).href,
  places: new URL("../data/geo/places.geo", import.meta.url).href,
} as const;
type FileId = keyof typeof FILES;
const loaded = new Map<FileId, Promise<GeoFile | Place[]>>();
function load(id: FileId): Promise<GeoFile | Place[]> {
  let p = loaded.get(id);
  if (!p) {
    p = fetch(FILES[id]).then((r) => { if (!r.ok) throw new Error(`${id}: ${r.status}`); return r.arrayBuffer(); })
      .then((b) => (id === "places" ? decodePlaces(new Uint8Array(b)) : decodeShapes(new Uint8Array(b))));
    p.catch(() => loaded.delete(id));
    loaded.set(id, p);
  }
  return p;
}
/** the files a scale needs: the finer ones from about a country across the map */
const DETAIL = 2600, STATES = 900;
const need = (k: number): FileId[] => [k < DETAIL ? "land-50" : "land-10", k < DETAIL ? "lakes-50" : "lakes-10", k < DETAIL ? "borders-50" : "borders-10",
  ...(k >= STATES ? [k < DETAIL * 2 ? "states-50" : "states-10"] as FileId[] : []), "places"];
/** the places shown at a scale: the largest few on the globe, more as it nears */
const rankAt = (k: number) => (k < 300 ? 1 : k < 700 ? 2 : k < 1500 ? 3 : k < 3000 ? 4 : k < 6000 ? 5 : k < 12000 ? 6 : k < 25000 ? 7 : 9);

const TONE: Record<string, string> = { blue: "--series1", ochre: "--c2", teal: "--c3", deep: "--deep", grey: "--mute", alert: "--alert" };


/** The maps whose box is open, in the order they opened, and the one Escape listener they share. One
 *  press closes one box: the box of the map the focus is in, else the one opened last. It closes none while the reader
 *  is typing (a field, a select, an editable block: Escape is theirs) or a dialog is open (Escape closes the dialog). */
const ESCAPES: { el: { current: HTMLElement | null }; shut: () => void }[] = [];
function escapeIsOthers(a: Element | null, doc: Document = document): boolean {
  if (a instanceof HTMLElement && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable || a.closest('[contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]'))) return true;
  return [...doc.querySelectorAll<HTMLElement>('dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"]')].some((d) => d.getClientRects().length > 0);
}
function escape(e: KeyboardEvent) {
  if (e.key !== "Escape" || e.defaultPrevented || !ESCAPES.length) return;
  const a = document.activeElement;
  const own = a ? ESCAPES.find((x) => x.el.current?.contains(a)) : undefined;
  if (!own && escapeIsOthers(a)) return;
  (own ?? ESCAPES[ESCAPES.length - 1]!).shut();
}

export function GeoMap({ points = [], many = [], lines = [], areas = [], scale, label, center, zoom = 1, height = 420, fit = false, noPlace = "globe", onPick, picked: pickedProp, className }: {
  /** with nothing to draw (no point, track or area): "words" says so under the map, in place of how to turn it
   * (a page file's map, whose rows may all lack a place); "globe", the default, leaves the map as it is,
   *  for a map that fills as its data comes */
  noPlace?: "globe" | "words";
  /** tracks through their fixes, coloured by `scale` */
  lines?: GeoLine[];
  /** areas: a warning polygon, a swath */
  areas?: GeoArea[];
  scale?: GeoScale;
  points?: GeoPoint[];
  /** tens of thousands of points, drawn as density far out and as dots close in */
  many?: GeoPoint[];
  /** what the map shows, said to a screen reader */
  label: string;
  /** where it opens, [lon, lat]; [0, 20] when left out and the map is not fitted */
  center?: [number, number];
  /** open on what it shows: centred on its points, tracks and many, as close as shows them all. One point
   *  alone opens on the region about it. A `center` given as well wins; with nothing to show, the whole Earth */
  fit?: boolean;
  /** how close it opens: 1 the whole Earth, 2 twice as close, up to about 3,000 for a county */
  zoom?: number;
  height?: number;
  onPick?: (p: GeoPoint | null) => void;
  /** a point to open on (its id) */
  picked?: string | null;
  className?: string;
}) {
  const t = useCopy();
  useTheme();
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: height });
  const [view, setView] = useState<View | null>(null);
  const [files, setFiles] = useState<Partial<Record<FileId, GeoFile | Place[]>>>({});
  const [picked, setPicked] = useState<string | null>(pickedProp ?? null);
  const [focused, setFocused] = useState(false);
  const [face, setFace] = useState(0);
  const denseMode = useRef(false), shownMany = useRef(0);
  const picks = useRef<GeoPoint | null>(null);
  const [manyMode, setManyMode] = useState<"density" | "dots" | null>(null);
  // a canvas never asks for a web font: load the page's face for the labels, and draw again once it is here
  useEffect(() => {
    const el = box.current; if (!el || typeof document === "undefined" || !document.fonts) return;
    const fam = getComputedStyle(el).getPropertyValue("--sans").trim();
    if (fam) void document.fonts.load(`600 13px ${fam}`).then(() => setFace((n) => n + 1)).catch(() => undefined);
  }, []);
  const k0 = wholeEarth(size.w || 600, size.h);
  // the box's size, and the view it opens on once it has one
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: Math.round(el.clientWidth), h: height }));
    ro.observe(el); setSize({ w: Math.round(el.clientWidth), h: height });
    return () => ro.disconnect();
  }, [height]);
  useEffect(() => {
    if (!size.w || view) return;
    // fitted to what it shows, where the page asks for that and names no centre of its own (a slot's one pin was on the
    // far side of the globe, the map open on 0, 20)
    const places = fit && !center ? [...points, ...many, ...lines.flatMap((l) => l.fixes)] : [];
    // with areas alone, on their edges: with a place or a track as well, on those, as before
    if (fit && !center && !places.length) for (const a of areas) for (const r of a.rings) for (const [lon, lat] of r) places.push({ lon, lat });
    const fitted = fit && !center ? fitView(places, size.w, size.h) : null;
    const at = center ?? [0, 20];
    setView(fitted ?? { lon: at[0], lat: at[1], k: Math.min(MAX_K, wholeEarth(size.w, size.h) * Math.max(1, zoom)) });
  }, [size.w, size.h, view, center, zoom, fit, points, many, lines, areas]);
  // the files this scale needs
  useEffect(() => {
    if (!view) return;
    let dead = false;
    for (const id of need(view.k)) if (!files[id]) void load(id).then((f) => { if (!dead) setFiles((x) => (x[id] ? x : { ...x, [id]: f })); }).catch(() => undefined);
    return () => { dead = true; };
  }, [view, files]);
  // a picked point from outside: open it, centred
  useEffect(() => {
    if (pickedProp === undefined) return;
    setPicked(pickedProp);
    const p = points.find((x) => x.id === pickedProp);
    if (p) setView((v) => (v ? { ...v, lon: p.lon, lat: p.lat } : v));
  }, [pickedProp, points]);

  const pr = useMemo(() => (view && size.w ? projector(view, size.w, size.h) : null), [view, size.w, size.h]);
  // drawing
  useEffect(() => {
    const c = cv.current, el = box.current;
    if (!c || !el || !view || !pr || !size.w) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1), W = size.w, H = size.h;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const g = c.getContext("2d"); if (!g) return;
    const css = getComputedStyle(el), v = (n: string, f: string) => css.getPropertyValue(n).trim() || f;
    const sea = v("--map-sea", "#dfe7ee"), landC = v("--map-land", "#f4f1ea"), line = v("--map-line", "#9aa5ad"), ink = v("--ink2", "#333"), halo = v("--sheet", "#fff"), ground = v("--ground", "#eee");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = ground; g.fillRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2, k = view.k;
    g.save();
    g.beginPath(); g.arc(cx, cy, k, 0, Math.PI * 2); g.fillStyle = sea; g.fill(); g.clip();
    const shapes = (id: FileId, ring: boolean, fill: string | null, stroke: string | null, width = 1, dash: number[] = []) => {
      const f = files[id] as GeoFile | undefined; if (!f) return;
      g.beginPath();
      for (const sh of f.shapes) {
        if (!mayShow(sh.box, view, pr.reach + 2)) continue;
        for (const run of project(sh, pr, k, ring)) {
          g.moveTo(cx + run[0]!, cy + run[1]!);
          for (let i = 2; i < run.length; i += 2) g.lineTo(cx + run[i]!, cy + run[i + 1]!);
          if (ring) g.closePath();
        }
      }
      if (fill) { g.fillStyle = fill; g.fill("evenodd"); }
      if (stroke) { g.setLineDash(dash); g.strokeStyle = stroke; g.lineWidth = width; g.stroke(); g.setLineDash([]); }
    };
    const fine = k >= DETAIL;
    shapes(fine ? "land-10" : "land-50", true, landC, line, 0.8);
    shapes(fine ? "lakes-10" : "lakes-50", true, sea, line, 0.6);
    if (k >= STATES) shapes(k < DETAIL * 2 ? "states-50" : "states-10", false, null, line, 0.7, [3, 3]);
    shapes(fine ? "borders-10" : "borders-50", false, null, line, 1.3);
    g.restore();
    g.beginPath(); g.arc(cx, cy, k, 0, Math.PI * 2); g.strokeStyle = line; g.lineWidth = 1; g.stroke();
    // places: the largest first, each kept clear of the ones before
    const font = v("--sans", "") || css.fontFamily || "sans-serif", boxes: [number, number, number, number][] = [];
    const placesF = files.places as Place[] | undefined;
    if (placesF) {
      const top = rankAt(k);
      g.font = `600 13px ${font}`; g.textBaseline = "middle";
      let shown = 0;
      for (const p of placesF) {
        if (p.rank > top) break;
        const [x, y, ok] = pr.at(p.lon, p.lat);
        const X = cx + x, Y = cy + y;
        if (!ok || X < 0 || X > W || Y < 0 || Y > H) continue;
        const wd = g.measureText(p.name).width, b: [number, number, number, number] = [X + 5, Y - 8, X + 9 + wd, Y + 8];
        if (b[2] > W || boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue;
        boxes.push(b);
        g.fillStyle = ink; g.beginPath(); g.arc(X, Y, 2.5, 0, Math.PI * 2); g.fill();
        g.lineWidth = 3; g.strokeStyle = halo; g.strokeText(p.name, X + 7, Y); g.fillText(p.name, X + 7, Y);
        if (++shown > 60) break;
      }
    }
    // areas, then tracks
    for (const a of areas) {
      const col = v(TONE[a.tone ?? "alert"]!, "#b3261e");
      g.beginPath();
      for (const ring of a.rings) {
        const sh = { pts: Float64Array.from(ring.flat()), box: [-180, -90, 180, 90] as [number, number, number, number] };
        for (const run of project(sh, pr, k, true)) { g.moveTo(cx + run[0]!, cy + run[1]!); for (let i = 2; i < run.length; i += 2) g.lineTo(cx + run[i]!, cy + run[i + 1]!); g.closePath(); }
      }
      g.globalAlpha = a.id === picked ? 0.38 : 0.22; g.fillStyle = col; g.fill("evenodd"); g.globalAlpha = 1;
      g.lineWidth = a.id === picked ? 3 : 2; g.strokeStyle = col; g.stroke();
    }
    const stops = [v("--c3", "#1a7f6e"), v("--c2", "#b07a00"), v("--alert", "#b3261e")];
    const colourOf = (x: number | undefined) => (x == null || !scale ? v("--ink2", "#333") : rampAt(stops, (x - scale.min) / Math.max(1e-9, scale.max - scale.min)));
    for (const ln of lines) {
      const at = ln.fixes.map((f) => { const [x, y, ok] = pr.at(f.lon, f.lat); return { X: cx + x, Y: cy + y, ok, f }; });
      g.lineCap = "round"; g.lineJoin = "round";
      for (let i = 1; i < at.length; i++) {
        const a = at[i - 1]!, b = at[i]!;
        if (!a.ok || !b.ok) continue;
        g.beginPath(); g.moveTo(a.X, a.Y); g.lineTo(b.X, b.Y);
        g.lineWidth = 6; g.strokeStyle = halo; g.stroke();
        g.lineWidth = 4; g.strokeStyle = colourOf(((a.f.v ?? 0) + (b.f.v ?? 0)) / 2); g.stroke();
      }
      for (const a of at) {
        if (!a.ok) continue;
        const on = picked === `${ln.id}:${ln.fixes.indexOf(a.f)}`;
        g.beginPath(); g.arc(a.X, a.Y, on ? 6 : 4, 0, Math.PI * 2); g.fillStyle = colourOf(a.f.v); g.fill();
        g.lineWidth = on ? 3 : 1.5; g.strokeStyle = on ? v("--ink", "#000") : halo; g.stroke();
      }
    }
    // many points: those in view, as density while there are more than can be told apart, else as dots
    if (many.length) {
      const seen: number[] = [];
      for (let i = 0; i < many.length; i++) {
        const q = many[i]!, [x, y, ok] = pr.at(q.lon, q.lat), X = cx + x, Y = cy + y;
        if (ok && X >= 0 && X <= W && Y >= 0 && Y <= H) seen.push(i, X, Y);
      }
      const n = seen.length / 3, blue = v("--series1", "#1d5fa8");
      denseMode.current = n > DOTS;
      setManyMode(denseMode.current ? "density" : "dots");
      if (denseMode.current) {
        const cols = Math.ceil(W / CELL), rows = Math.ceil(H / CELL), count = new Uint32Array(cols * rows);
        let top = 1;
        for (let j = 0; j < seen.length; j += 3) { const c = Math.min(cols - 1, Math.floor(seen[j + 1]! / CELL)) + cols * Math.min(rows - 1, Math.floor(seen[j + 2]! / CELL)); top = Math.max(top, ++count[c]!); }
        g.fillStyle = blue;
        for (let c = 0; c < count.length; c++) {
          if (!count[c]) continue;
          g.globalAlpha = 0.18 + 0.72 * (Math.log(1 + count[c]!) / Math.log(1 + top));
          g.fillRect((c % cols) * CELL, Math.floor(c / cols) * CELL, CELL - 1, CELL - 1);
        }
        g.globalAlpha = 1;
      } else {
        g.fillStyle = blue; g.strokeStyle = halo; g.lineWidth = 1;
        for (let j = 0; j < seen.length; j += 3) { g.beginPath(); g.arc(seen[j + 1]!, seen[j + 2]!, 3.5, 0, Math.PI * 2); g.globalAlpha = 0.8; g.fill(); g.globalAlpha = 1; g.stroke(); }
      }
      shownMany.current = n;
    }
    // the page's points
    for (const p of points) {
      const [x, y, ok] = pr.at(p.lon, p.lat);
      if (!ok) continue;
      const r = p.r ?? 6, on = p.id === picked;
      g.beginPath(); g.arc(cx + x, cy + y, r, 0, Math.PI * 2);
      g.fillStyle = v(TONE[p.tone ?? "blue"]!, "#1d5fa8"); g.globalAlpha = on ? 1 : 0.85; g.fill(); g.globalAlpha = 1;
      g.lineWidth = on ? 3 : 1.5; g.strokeStyle = on ? v("--ink", "#000") : halo; g.stroke();
    }
    // the picked one of many, ringed
    const pm = many.find((x) => x.id === picked);
    if (pm) { const [x, y, ok] = pr.at(pm.lon, pm.lat); if (ok) { g.beginPath(); g.arc(cx + x, cy + y, 6, 0, Math.PI * 2); g.lineWidth = 3; g.strokeStyle = v("--ink", "#000"); g.stroke(); } }
  }, [view, pr, files, points, many, lines, areas, scale, picked, size, face]);

  // turning, panning and zooming
  const zoomBy = useCallback((f: number, at?: [number, number]) => setView((v) => {
    if (!v || !size.w) return v;
    const k = Math.max(k0, Math.min(MAX_K, v.k * f));
    if (!at || k === v.k) return { ...v, k };
    // keep the place under `at` under it
    const p = projector(v, size.w, size.h).back(at[0], at[1]);
    if (!p) return { ...v, k };
    const s = 1 - v.k / k;
    return { lon: v.lon + (p[0] - v.lon) * s, lat: Math.max(-89, Math.min(89, v.lat + (p[1] - v.lat) * s)), k };
  }), [k0, size.w, size.h]);
  const panBy = useCallback((dx: number, dy: number) => setView((v) => {
    if (!v) return v;
    const c = Math.max(0.15, Math.cos(v.lat * Math.PI / 180));
    return { lon: ((v.lon - (dx / v.k) * (180 / Math.PI) / c + 540) % 360) - 180, lat: Math.max(-89, Math.min(89, v.lat + (dy / v.k) * (180 / Math.PI))), k: v.k };
  }), []);
  const ptrs = useRef(new Map<number, [number, number]>()), moved = useRef(0), pinch = useRef(0);
  const pick = (X: number, Y: number) => {
    if (!pr) return;
    let best: GeoPoint | null = null, bd = 22;
    // density: a press zooms in three times about it, until the points can be told apart
    if (many.length && denseMode.current) {
      const near = points.some((p) => { const [x, y, ok] = pr.at(p.lon, p.lat); return ok && Math.hypot(size.w / 2 + x - X, size.h / 2 + y - Y) < 22; });
      if (!near) { zoomBy(3, [X - size.w / 2, Y - size.h / 2]); return; }
    }
    if (many.length && !denseMode.current) for (const p of many) {
      const [x, y, ok] = pr.at(p.lon, p.lat); if (!ok) continue;
      const d = Math.hypot(size.w / 2 + x - X, size.h / 2 + y - Y);
      if (d < Math.min(bd, 14)) { bd = d; best = p; }
    }
    for (const p of points) {
      const [x, y, ok] = pr.at(p.lon, p.lat); if (!ok) continue;
      const d = Math.hypot(size.w / 2 + x - X, size.h / 2 + y - Y);
      if (d < bd) { bd = d; best = p; }
    }
    // a fix on a track: its words and value
    for (const ln of lines) ln.fixes.forEach((f, i) => {
      const [x, y, ok] = pr.at(f.lon, f.lat); if (!ok) return;
      const d = Math.hypot(size.w / 2 + x - X, size.h / 2 + y - Y);
      if (d < Math.min(bd, 16)) { bd = d; best = { id: `${ln.id}:${i}`, lon: f.lon, lat: f.lat, label: ln.label, sub: [f.label, f.v != null && scale ? `${f.v}${scale.unit ? ` ${scale.unit}` : ""}` : ""].filter(Boolean).join(", ") || undefined }; }
    });
    // inside an area (the last drawn first): its name. A hole in it is not in it: it is drawn clear
    if (!best) for (const a of [...areas].reverse()) {
      const inside = a.rings.filter((ring) => {
        const ptsXY = ring.map(([lon, lat]) => { const [x, y, ok] = pr.at(lon, lat); return ok ? [size.w / 2 + x, size.h / 2 + y] : null; });
        if (ptsXY.some((q) => !q)) return false;
        let c = false;
        for (let i = 0, j = ptsXY.length - 1; i < ptsXY.length; j = i++) { const [xi, yi] = ptsXY[i]!, [xj, yj] = ptsXY[j]!; if ((yi! > Y) !== (yj! > Y) && X < ((xj! - xi!) * (Y - yi!)) / (yj! - yi!) + xi!) c = !c; }
        return c;
      }).length % 2 === 1;
      if (inside) { const [lon, lat] = pr.back(X - size.w / 2, Y - size.h / 2) ?? [0, 0]; best = { id: a.id, lon, lat, label: a.label, sub: a.sub }; break; }
    }
    picks.current = best;
    setPicked(best?.id ?? null); onPick?.(best);
  };
  const local = (e: { clientX: number; clientY: number }): [number, number] => { const r = cv.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  // a press that began on the open box, not the map: a drag from it turns the map, a plain press on it picks nothing
  const fromBox = useRef(false);
  const down = (e: React.PointerEvent) => { fromBox.current = false; cv.current?.setPointerCapture(e.pointerId); ptrs.current.set(e.pointerId, local(e)); moved.current = 0; pinch.current = 0; };
  // The box lies over the map, so a drag that began on it went nowhere. It now hands the pointer to the map (the canvas
  // takes the capture, and its own move and up follow), unless the press is on the box's link or its close button. The
  // box's words can be selected again. A mouse that goes down on the words selects them, as on any page; one that goes
  // down on the rest of the box, and a finger anywhere on it, turns the map as before (a finger selects by a long
  // press, which is no drag).
  const boxDown = (e: React.PointerEvent) => {
    const on = e.target as HTMLElement;
    if (on.closest("a, button") || (e.pointerType === "mouse" && on.closest("b, span"))) return;
    down(e); fromBox.current = true;
  };
  const move = (e: React.PointerEvent) => {
    const was = ptrs.current.get(e.pointerId); if (!was) return;
    const now = local(e); ptrs.current.set(e.pointerId, now);
    if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()] as [[number, number], [number, number]];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch.current) zoomBy(d / pinch.current, [(a[0] + b[0]) / 2 - size.w / 2, (a[1] + b[1]) / 2 - size.h / 2]);
      pinch.current = d; moved.current += 10;
      return;
    }
    moved.current += Math.abs(now[0] - was[0]) + Math.abs(now[1] - was[1]);
    panBy(now[0] - was[0], now[1] - was[1]);
  };
  const up = (e: React.PointerEvent) => {
    const at = ptrs.current.get(e.pointerId); ptrs.current.delete(e.pointerId);
    if (at && moved.current < 6 && ptrs.current.size === 0 && !fromBox.current) pick(at[0], at[1]);
    if (ptrs.current.size < 2) pinch.current = 0;
  };
  useEffect(() => {
    const c = cv.current; if (!c) return;
    // the wheel zooms once the map has the focus (a press on it), so a page scrolls past it as a page
    const wheel = (e: WheelEvent) => {
      if (!focused && !e.ctrlKey) return;
      e.preventDefault();
      const r = c.getBoundingClientRect();
      zoomBy(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0025)), [e.clientX - r.left - size.w / 2, e.clientY - r.top - size.h / 2]);
    };
    c.addEventListener("wheel", wheel, { passive: false });
    return () => c.removeEventListener("wheel", wheel);
  }, [focused, zoomBy, size.w, size.h]);
  const key = (e: React.KeyboardEvent) => {
    const step = 60, m: Record<string, () => void> = {
      ArrowLeft: () => panBy(step, 0), ArrowRight: () => panBy(-step, 0), ArrowUp: () => panBy(0, step), ArrowDown: () => panBy(0, -step),
      "+": () => zoomBy(1.6), "=": () => zoomBy(1.6), "-": () => zoomBy(1 / 1.6), "0": () => setView((v) => (v ? { ...v, k: k0 } : v)), Escape: () => { setPicked(null); onPick?.(null); },
    };
    const f = m[e.key]; if (!f) return;
    e.preventDefault(); f();
  };
  const p = points.find((x) => x.id === picked) ?? many.find((x) => x.id === picked) ?? (picks.current?.id === picked ? picks.current : null);
  const at = p && pr ? pr.at(p.lon, p.lat) : null;
  // The open box, placed clear of its own point (lib/beside): measured once it is drawn, and again when its words
  // change. Until then it is taken for the size its style allows.
  const pop = useRef<HTMLDivElement>(null);
  const [popSize, setPopSize] = useState({ w: 210, h: 90 });
  const open = !!(p && at && at[2]);
  useLayoutEffect(() => {
    const el = pop.current; if (!el) return;
    const w = el.offsetWidth, h = el.offsetHeight;
    setPopSize((was) => (was.w === w && was.h === h ? was : { w, h }));
  }, [open, p?.id, p?.label, p?.sub, size.w]);
  // the view's other points, in its px: the box takes the side that hides fewest of them
  const others = useMemo(() => {
    if (!open || !pr) return [];
    const out: [number, number][] = [];
    for (const x of [...points, ...many.slice(0, 4000)]) { if (x.id === picked) continue; const [X, Y, ok] = pr.at(x.lon, x.lat); if (ok) out.push([size.w / 2 + X, size.h / 2 + Y]); }
    return out;
  }, [open, pr, points, many, picked, size.w, size.h]);
  const placed = open ? placeBeside([size.w / 2 + at![0], size.h / 2 + at![1]], popSize, { w: size.w, h: size.h }, (p as GeoPoint).r ?? 8, 6, 8, others) : null;
  // Escape closes the open box wherever the focus is (it took a press on the map first). One press closes one box
  // (lib-level ESCAPES, below: with two maps on a page it closed both), and it is left to whoever owns it while the
  // reader is typing or a dialog is open.
  const shut = useCallback(() => { setPicked(null); onPick?.(null); }, [onPick]);
  const shutNow = useRef(shut); shutNow.current = shut;
  useEffect(() => {
    if (!open) return;
    const mine = { el: box, shut: () => shutNow.current() };
    ESCAPES.push(mine);
    if (ESCAPES.length === 1) document.addEventListener("keydown", escape);
    return () => { const i = ESCAPES.indexOf(mine); if (i >= 0) ESCAPES.splice(i, 1); if (!ESCAPES.length) document.removeEventListener("keydown", escape); };
  }, [open]);
  // a point's link: a page of this site is opened in place, another address by the browser; an address a browser would
  // read another way than it is written is no link at all (lib/insite)
  const go = (href: string) => (inSite(href) ? navigate(href) : (location.href = href));
  const link = fairAddress(p?.href);
  const zoomWord = view ? Math.round(view.k / k0) : 1;
  return (
    <figure className={`geo-map${className ? ` ${className}` : ""}`} data-k="geo-map" data-zoom={zoomWord} data-many={many.length ? manyMode ?? undefined : undefined} data-lon={view?.lon.toFixed(2)} data-lat={view?.lat.toFixed(2)}>
      <div ref={box} className="geo-box" style={{ height }}>
        <canvas ref={cv} role="img" aria-label={`${label}. ${saidOf(t, points.length + many.length, lines.length, lines.reduce((a, l) => a + l.fixes.length, 0))}`} tabIndex={0} style={{ width: "100%", height }}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} />
        <div className="geo-tools">
          <button type="button" className="btn quiet" aria-label={t("kit.geo.in")} title={t("kit.geo.in")} onClick={() => zoomBy(2)}>+</button>
          <button type="button" className="btn quiet" aria-label={t("kit.geo.out")} title={t("kit.geo.out")} onClick={() => zoomBy(0.5)}>−</button>
          <button type="button" className="btn quiet" aria-label={t("kit.geo.whole")} title={t("kit.geo.whole")} onClick={() => setView((v) => (v ? { ...v, k: k0 } : v))}>◯</button>
        </div>
        {p && placed ? (
          <div ref={pop} className="geo-pop" role="status" data-side={placed.side} style={{ left: placed.left, top: placed.top }} onPointerDown={boxDown}>
            <b>{p.label}</b>{p.sub ? <span>{p.sub}</span> : null}
            {link ? <a href={link} rel={relFor(link)} data-outside={outsideHost(link) ?? undefined} onClick={(e) => { e.preventDefault(); go(link); }}>{t("kit.geo.open")}{outsideHost(link) ? <OutsideEnd host={outsideHost(link)!} /> : null}</a> : null}
            <button type="button" className="geo-x" aria-label={t("kit.geo.close")} onClick={shut}>×</button>
          </div>
        ) : null}
      </div>
      {scale && lines.length ? (
        <p className="geo-scale" aria-label={t("kit.geo.scale", { label: scale.label, min: scale.min, max: scale.max, unit: scale.unit ?? "" })}>
          <span>{scale.label}</span><b>{scale.min}{scale.unit ? ` ${scale.unit}` : ""}</b><i aria-hidden="true" /><b>{scale.max}{scale.unit ? ` ${scale.unit}` : ""}</b>
        </p>
      ) : null}
      {noPlace === "words" && !points.length && !many.length && !lines.some((l) => l.fixes.length) && !areas.length
        ? <figcaption className="geo-hint note" role="status" data-k="geo-none">{t("kit.geo.none")}</figcaption>
        : <figcaption className="geo-hint note">{t(focused ? "kit.geo.keys" : "kit.geo.hint")}</figcaption>}
      {points.length ? (
        <details className="geo-list">
          <summary>{points.length === 1 ? t("kit.geo.listOne") : t("kit.geo.list", { n: points.length })}</summary>
          <ul>{points.slice(0, 300).map((x) => <li key={x.id}><button type="button" className="btn quiet" onClick={() => { setPicked(x.id); onPick?.(x); setView((v) => (v ? { ...v, lon: x.lon, lat: x.lat } : v)); }}>{x.label}{x.sub ? <small>{x.sub}</small> : null}</button></li>)}</ul>
        </details>
      ) : null}
    </figure>
  );
}
