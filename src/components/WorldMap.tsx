// The world with points on it: the land as one SVG path (Natural Earth 1:110m, public domain, bundled in the kit as
// data/world-110m.json and loaded as its own chunk the first time a map is drawn: no CDN, no fetch, kept offline with
// the app), an equirectangular projection, cropped to `bbox` ([west, south, east, north]) when given. A point is a
// dot with its size (`r`, or `size` scaled so the largest is 9), its tone (`cls`: blue, ochre, teal, deep, grey; an
// app's own class works too), a ring when `marked`, faded by `age` (0 newest to 4 oldest) with by="age". Points at
// the same seat spread into a swarm (the golden angle, the radius by the square root of the rank), so a hundred at
// one place read as a hundred. Each is a keyboard stop with its label as its title; a press calls onPick or goes to
// its href. Drawn in the theme's map tokens. From an app's advisories map (the swarm, the date line) and an app's dex
// (the crop, the sizes).
import { useEffect, useState } from "react";
import { navigate } from "../lib/router";
import { dotRadius, sizeTop } from "../lib/dotsize";

export interface MapPoint { id: string; lat: number; lon: number; r?: number; size?: number; cls?: string; marked?: boolean; label: string; href?: string; age?: number }
interface Land { features: { geometry: { type: "Polygon" | "MultiPolygon"; coordinates: number[][][] | number[][][][] } }[] }

const W = 1000, H = 500, GOLDEN = 2.399963;
const px = (lon: number) => ((lon + 180) / 360) * W, py = (lat: number) => ((90 - lat) / 180) * H;
const ring = (r: number[][], shift = 0) => r.map(([lon, lat], i) => `${i ? "L" : "M"}${px(lon + shift).toFixed(1)} ${py(lat).toFixed(1)}`).join("") + "Z";
function rings(r: number[][]): string[] {   // a ring across the date line is unwrapped and drawn again a world over, so the frame clips each half
  let off = 0, prev = r[0][0], jumped = false;
  const run = r.map(([lon, lat]) => { if (lon - prev > 180) { off -= 360; jumped = true; } else if (prev - lon > 180) { off += 360; jumped = true; } prev = lon; return [lon + off, lat]; });
  if (!jumped) return [ring(r)];
  const lo = Math.min(...run.map((p) => p[0])), hi = Math.max(...run.map((p) => p[0]));
  if (hi - lo >= 359) return [ring(r)];
  return [ring(run), ring(run, lo < -180 ? 360 : -360)];
}
let land: Promise<string> | null = null;
const landPath = () => (land ??= import("../data/world-110m.json").then((m) => {
  const geo = (m as unknown as { default: Land }).default ?? (m as unknown as Land), parts: string[] = [];
  for (const f of geo.features) for (const poly of (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) as number[][][][]) for (const r of poly) parts.push(...rings(r));
  return parts.join("");
}));

export function WorldMap({ points, label, bbox, onPick, picked, by = "kind" }: { points: MapPoint[]; label: string; bbox?: [number, number, number, number]; onPick?: (p: MapPoint) => void; picked?: string | null; by?: "kind" | "age" }) {
  const [path, setPath] = useState<string | null>(null);
  useEffect(() => { let dead = false; void landPath().then((p) => { if (!dead) setPath(p); }); return () => { dead = true; }; }, []);
  const top = sizeTop(points);
  const seen = new Map<string, number>();
  const placed = points.map((d) => {
    const key = `${d.lat.toFixed(2)},${d.lon.toFixed(2)}`, k = seen.get(key) ?? 0; seen.set(key, k + 1);
    const dist = k ? 2.1 * Math.sqrt(k) : 0, r = d.r ?? (d.size != null ? dotRadius(d.size, top) : 3);
    return { ...d, r, cx: px(d.lon) + dist * Math.cos(k * GOLDEN), cy: py(d.lat) + dist * Math.sin(k * GOLDEN) };
  }).sort((a, b) => Number(!!a.marked) - Number(!!b.marked) || (by === "age" ? (b.age ?? 4) - (a.age ?? 4) : 0) || b.r - a.r);
  const [w, s, e, n] = bbox ?? [-180, -90, 180, 90];
  const vb = `${px(w).toFixed(1)} ${py(n).toFixed(1)} ${(px(e) - px(w)).toFixed(1)} ${(py(s) - py(n)).toFixed(1)}`;
  const press = (d: MapPoint) => { if (onPick) onPick(d); else if (d.href) navigate(d.href); };
  return (
    <svg className={`world-map by-${by}`} viewBox={vb} role="img" aria-label={label} overflow="hidden" data-k="world-map">
      <rect className="sea" x={px(w)} y={py(n)} width={px(e) - px(w)} height={py(s) - py(n)} />
      {path ? <path className="land" d={path} /> : null}
      <g className="dots">
        {placed.map((d) => (
          <circle key={d.id} className={`pt ${d.cls ?? "blue"} age-${d.age ?? 4}${d.marked ? " marked" : ""}${picked === d.id ? " picked" : ""}`} cx={d.cx.toFixed(1)} cy={d.cy.toFixed(1)} r={d.r.toFixed(1)}
            tabIndex={0} onClick={() => press(d)} onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); press(d); } }}><title>{d.label}</title></circle>
        ))}
      </g>
    </svg>
  );
}
