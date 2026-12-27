// A street map with points on it, drawn by MapLibre GL (an optional peer of the kit: an app that uses this installs
// maplibre-gl) from the box's own vector tiles, so nothing loads from another host; the renderer is a chunk of its
// own, loaded the first time a map shows. The style is lib/maps baseStyle, from the theme's map tokens, drawn again
// when the theme changes. A point is a dot (the brand colour and larger when `strong`), pressed for its words in the
// caption. The first view frames the points. Where the device has no WebGL it says so. From an app's Nearby page
// (src/components/StreetMap.tsx); events and an app want the same.
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { GeoJSONSource, Map as MlMap } from "maplibre-gl";
import { baseStyle, hasWebGL, type TileSource } from "../lib/maps";
import { token, useTheme } from "../lib/theme";

export interface StreetPoint { id: string; lat: number; lon: number; strong?: boolean; label: string; more?: ReactNode }

const featuresOf = (pts: StreetPoint[]) => ({ type: "FeatureCollection" as const, features: pts.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon)).map((p) => ({ type: "Feature" as const, properties: { id: p.id, strong: p.strong ? 1 : 0 }, geometry: { type: "Point" as const, coordinates: [p.lon, p.lat] } })) });
function boundsOf(pts: StreetPoint[]): [[number, number], [number, number]] | null {
  const ok = pts.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon)); if (!ok.length) return null;
  const lo = ok.map((p) => p.lon), la = ok.map((p) => p.lat);
  return [[Math.min(...lo), Math.min(...la)], [Math.max(...lo), Math.max(...la)]];
}
function lay(m: MlMap, pts: StreetPoint[]) {
  const data = featuresOf(pts), src = m.getSource("pts") as GeoJSONSource | undefined;
  if (src) { src.setData(data); return; }
  m.addSource("pts", { type: "geojson", data });
  m.addLayer({ id: "pts", type: "circle", source: "pts", paint: {
    "circle-color": ["case", ["==", ["get", "strong"], 1], token("--brand", "#005256"), token("--series1", "#2f55a4")],
    "circle-radius": ["interpolate", ["linear"], ["zoom"], 4, ["case", ["==", ["get", "strong"], 1], 5, 4], 15, ["case", ["==", ["get", "strong"], 1], 9, 6]],
    "circle-stroke-color": token("--sheet", "#ffffff"), "circle-stroke-width": 1.2, "circle-opacity": 0.9 } });
}

export function StreetMap({ points, label, tiles, hint = "press a dot for its name" }: { points: StreetPoint[]; label: string; tiles?: TileSource; hint?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), map = useRef<MlMap | null>(null);
  const [picked, setPicked] = useState<StreetPoint | null>(null), [ready, setReady] = useState(false), [gl] = useState(hasWebGL);
  const theme = useTheme();
  const latest = useRef(points); latest.current = points;
  const byId = useRef(new Map<string, StreetPoint>()); byId.current = new Map(points.map((p) => [p.id, p]));
  useEffect(() => {
    if (!gl || !box.current) return;
    let dead = false, seen: ResizeObserver | null = null;
    // maplibre-gl 6 runs its tile worker from a file of its own, which a bundle does not carry by itself: ?worker&url has
    // the build emit it beside the chunks as a .js (as .mjs, nginx without that type sent it as octet-stream under
    // nosniff and the browser refused it), and setWorkerUrl points the renderer at it (worker-src 'self')
    void Promise.all([import("maplibre-gl"), import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"), import("maplibre-gl/dist/maplibre-gl.css")]).then(([ml, worker]) => {
      if (dead || !box.current) return;
      if (ml.getWorkerUrl() !== worker.default) ml.setWorkerUrl(worker.default);
      const b = boundsOf(latest.current);
      const m = new ml.Map({ container: box.current, style: baseStyle(tiles), attributionControl: tiles?.attribution ? { compact: true } : false, maxZoom: 17, dragRotate: false, pitchWithRotate: false,
        cooperativeGestures: true, ...(b ? { bounds: b, fitBoundsOptions: { padding: 28, maxZoom: 15 } } : {}) });
      m.touchZoomRotate.disableRotation();
      m.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
      m.on("load", () => { if (dead) return; lay(m, latest.current); setReady(true); });
      m.on("click", "pts", (e) => { const id = e.features?.[0]?.properties?.id as string | undefined; setPicked(id ? byId.current.get(id) ?? null : null); });
      map.current = m;
      seen = new ResizeObserver(() => m.resize()); seen.observe(box.current);
    });
    return () => { dead = true; seen?.disconnect(); map.current?.remove(); map.current = null; setReady(false); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl]);
  useEffect(() => {
    const m = map.current; if (!m || !ready) return;
    m.setStyle(baseStyle(tiles), { diff: false }); m.once("style.load", () => lay(m, latest.current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);
  useEffect(() => {
    const m = map.current; if (!m || !ready || !m.isStyleLoaded()) return;
    lay(m, points); const b = boundsOf(points); if (b) m.fitBounds(b, { padding: 28, maxZoom: 15, duration: 0 });
  }, [points, ready]);
  if (!gl) return <p className="note" data-k="street-none">This device cannot draw the street map (no WebGL).</p>;
  return (
    <section className="street-map-box" data-k="street-map" data-ready={ready ? "" : undefined}>
      <div className="street-map" ref={box} role="region" aria-label={label} />
      <p className="street-caption" aria-live="polite">{picked ? <><b>{picked.label}</b>{picked.more ? <small> {picked.more}</small> : null}</> : <small>{hint}</small>}</p>
    </section>
  );
}
