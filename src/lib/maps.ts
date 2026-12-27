// A MapLibre style built from the theme's map tokens (--map-sea, --map-land, --map-line, --line, --tint, --mute), for
// vector tiles in the OpenMapTiles schema served from the box's own tile server: land, green, parks, water, buildings,
// the roads in three weights, the boundaries. No labels (they need font files a tile server rarely has). Without
// `tiles` it is the land alone, for points on a plain ground. Call it again when the theme changes (components/
// StreetMap does). From an app's StreetMap and an app's mapbase. Types only from maplibre-gl, so this module costs
// nothing until a map is drawn.
import type { StyleSpecification } from "maplibre-gl";
import { token } from "./theme";

export interface TileSource { tiles: string; minzoom?: number; maxzoom?: number; bounds?: [number, number, number, number]; attribution?: string }

export function baseStyle(src?: TileSource): StyleSpecification {
  const sea = token("--map-sea", "#d9eef0"), land = token("--map-land", "#f4f1ea"), coast = token("--map-line", "#8a8f98");
  const line = token("--line", "#dcd9d3"), tint = token("--tint", "#d7f2f3"), mute = token("--mute", "#5e646a");
  const major = ["motorway", "trunk", "primary"], mid = ["secondary", "tertiary"];
  if (!src) return { version: 8, sources: {}, layers: [{ id: "land", type: "background", paint: { "background-color": land } }] };
  // an absolute address: the renderer fetches tiles in a worker, which cannot resolve a path against the page
  const tiles = new URL(src.tiles, location.href).toString().replace(/%7B/g, "{").replace(/%7D/g, "}");
  return {
    version: 8,
    sources: { omt: { type: "vector", tiles: [tiles], minzoom: src.minzoom ?? 0, maxzoom: src.maxzoom ?? 14, ...(src.bounds ? { bounds: src.bounds } : {}), ...(src.attribution ? { attribution: src.attribution } : {}) } },
    layers: [
      { id: "land", type: "background", paint: { "background-color": land } },
      { id: "green", type: "fill", source: "omt", "source-layer": "landcover", filter: ["in", ["get", "class"], ["literal", ["grass", "wood", "farmland"]]], paint: { "fill-color": tint, "fill-opacity": 0.45 } },
      { id: "park", type: "fill", source: "omt", "source-layer": "park", paint: { "fill-color": tint, "fill-opacity": 0.6 } },
      { id: "water", type: "fill", source: "omt", "source-layer": "water", paint: { "fill-color": sea } },
      { id: "waterway", type: "line", source: "omt", "source-layer": "waterway", paint: { "line-color": sea, "line-width": 1.2 } },
      { id: "building", type: "fill", source: "omt", "source-layer": "building", minzoom: 14, paint: { "fill-color": line, "fill-opacity": 0.55 } },
      { id: "minor", type: "line", source: "omt", "source-layer": "transportation", filter: ["!", ["in", ["get", "class"], ["literal", [...major, ...mid, "rail", "path"]]]], minzoom: 12, paint: { "line-color": line, "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.6, 16, 4] } },
      { id: "mid", type: "line", source: "omt", "source-layer": "transportation", filter: ["in", ["get", "class"], ["literal", mid]], paint: { "line-color": coast, "line-opacity": 0.6, "line-width": ["interpolate", ["linear"], ["zoom"], 9, 0.5, 16, 6] } },
      { id: "major", type: "line", source: "omt", "source-layer": "transportation", filter: ["in", ["get", "class"], ["literal", major]], paint: { "line-color": coast, "line-width": ["interpolate", ["linear"], ["zoom"], 6, 0.8, 16, 9] } },
      { id: "boundary", type: "line", source: "omt", "source-layer": "boundary", filter: ["<=", ["get", "admin_level"], 6], paint: { "line-color": mute, "line-dasharray": [3, 2], "line-width": 1 } },
    ],
  };
}

export function hasWebGL(): boolean {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}
