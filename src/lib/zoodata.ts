// The zoo's made-up data at an app's scale: each catalogue built from a seed, so it is the same on every load and in
// the check.
import type { Kind } from "./kinds";
import type { ServerAnswer, ServerQuery } from "./serverpage";

/** a seeded random number (mulberry32): the same catalogue on every load */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Quake { id: string; n: number; time: string; mag: number; place: string; depth: number }
const PLACES = ["Kermadec Islands", "Hokkaido", "Atacama", "Aleutian Islands", "Sumatra", "Tonga", "Kamchatka", "Vanuatu", "Luzon", "Oaxaca", "Fiji", "Crete"];

/** 11,112 earthquakes, one a few hours apart back, as a server would hold them */
export function catalogue(): Quake[] {
  const r = seeded(4711);
  const out: Quake[] = [];
  let t = Date.UTC(2026, 10, 1);
  for (let i = 0; i < 11112; i++) {
    t -= Math.round((1 + r() * 7) * 3600_000);
    out.push({ id: `q${i + 1}`, n: i + 1, time: new Date(t).toISOString().slice(0, 16).replace("T", " "), mag: Math.round((4.5 + -Math.log(1 - r() * 0.999) * 0.45) * 10) / 10,
      place: PLACES[Math.floor(r() * PLACES.length)]!, depth: Math.round(5 + r() * 600) });
  }
  return out;
}

let held: Quake[] | null = null;
/** the made-up server: sorts the whole catalogue as asked and gives one page, after a moment, as a network would */
export async function quakeServer(q: ServerQuery, signal: AbortSignal): Promise<ServerAnswer<Quake>> {
  held ??= catalogue();
  await new Promise<void>((ok, no) => { const id = setTimeout(ok, 120); signal.addEventListener("abort", () => { clearTimeout(id); no(new DOMException("aborted", "AbortError")); }); });
  const by = q.sort as keyof Quake;
  const rows = q.sort && q.sort in held[0]! ? [...held].sort((a, b) => (a[by] < b[by] ? -1 : a[by] > b[by] ? 1 : a.n - b.n) * (q.dir === "desc" ? -1 : 1)) : held;
  return { rows: rows.slice((q.page - 1) * q.per, q.page * q.per), total: rows.length };
}

/** Seven kinds of event for the zoo's badges and chips, each colour held to 3:1 on every built-in theme
 *  (test/kinds.test.ts); the example app names them as its own `kinds`, so the zoo shows an app's kinds as an app has them */
export const ZOO_KINDS: Record<string, Kind> = {
  quake: { label: "Earthquake", glyph: "⏚", light: "#8a4b00", dark: "#f0a050" },
  volcano: { label: "Volcano", glyph: "▲", light: "#b3261e", dark: "#ff8a80" },
  flood: { label: "Flood", glyph: "≈", light: "#1d5fa8", dark: "#7fb4ff" },
  storm: { label: "Storm", glyph: "⛈", light: "#5b3fa0", dark: "#b9a3ff" },
  flare: { label: "Solar flare", glyph: "❂", light: "#8a6d00", dark: "#f2d25c" },
  wildfire: { label: "Wildfire", glyph: "🜂", light: "#a8380d", dark: "#ff9a6b" },
  tornado: { label: "Tornado", glyph: "▽", light: "#256b3a", dark: "#7fd69a" },
};

/** a few minutes of made-up pulses for the zoo's ticker: a kind, a clock time, what, how severe */
export const ZOO_PULSES: { kind: string; time: string; what: string; sev: number }[] = [
  { kind: "quake", time: "14:02", what: "M6.1 off Tonga", sev: 2 },
  { kind: "flood", time: "13:58", what: "Gauge over flood stage, Ohio River", sev: 1 },
  { kind: "flare", time: "13:51", what: "X1.2 flare", sev: 3 },
  { kind: "wildfire", time: "13:47", what: "New hot spot, Mendocino", sev: 0 },
  { kind: "tornado", time: "13:40", what: "Report near Norman, OK", sev: 2 },
  { kind: "volcano", time: "13:33", what: "Ash advisory, Sakurajima", sev: 1 },
];

/** Made-up tests a year, 1945 to 1998, in four kinds (in the air, underground, under water, in space), for the zoo's
 * stacked bars with marked moments: seeded, so the same on every load */
export function zooTests(): { t: string; v: number[] }[] {
  const r = seeded(1963);
  return Array.from({ length: 54 }, (_, i) => {
    const y = 1945 + i, ramp = Math.min(1, i / 12), air = y < 1963 ? Math.round((10 + r() * 60) * ramp) : y < 1981 ? Math.round(r() * 8) : 0;
    const under = y < 1957 ? 0 : Math.round((y < 1963 ? 5 + r() * 20 : 30 + r() * 40) * (y > 1992 ? 0.1 : 1));
    return { t: String(y), v: [air, under, y < 1963 && r() < 0.3 ? 1 + Math.round(r() * 2) : 0, y > 1957 && y < 1963 && r() < 0.4 ? 1 : 0] };
  });
}

/** A research note with mathematics, in each of the kit's languages, for the zoo's math specimen: kept here,
 *  not in the copy files, since TeX's braces ({d}) would read there as values to fill */
export const ZOO_MATH: Record<string, string> = {
  "en": "The Gutenberg–Richter law says the number of quakes of magnitude $M$ or more falls as $\\log_{10} N = a - bM$, with $b \\approx 1$.\n\n$$\n\\Delta t = \\frac{d}{v_p} - \\frac{d}{v_s}, \\qquad d \\approx 8\\,\\Delta t\\ \\text{km}\n$$\n\nA reading costs $5 and a year $10. A formula that does not parse: $\\frac{a$.",
  "es": "La ley de Gutenberg–Richter dice que el número de terremotos de magnitud $M$ o más cae como $\\log_{10} N = a - bM$, con $b \\approx 1$.\n\n$$\n\\Delta t = \\frac{d}{v_p} - \\frac{d}{v_s}, \\qquad d \\approx 8\\,\\Delta t\\ \\text{km}\n$$\n\nUna lectura cuesta $5 y un año $10. Una fórmula que no se entiende: $\\frac{a$.",
  "ja": "グーテンベルク・リヒター則によれば、マグニチュード $M$ 以上の地震の数は $\\log_{10} N = a - bM$ のように減り、$b \\approx 1$ です。\n\n$$\n\\Delta t = \\frac{d}{v_p} - \\frac{d}{v_s}, \\qquad d \\approx 8\\,\\Delta t\\ \\text{km}\n$$\n\n読み取り 1 回は $5、1 年は $10 です。解釈できない数式： $\\frac{a$。"
};

/** A dozen made-up earthquakes around the Pacific for the zoo's map: where real ones are, not real ones */
export const ZOO_QUAKES: { id: string; lon: number; lat: number; mag: number; place: string }[] = [
  { id: "z1", lon: 142.37, lat: 38.30, mag: 7.1, place: "off Miyagi, Japan" }, { id: "z2", lon: 139.69, lat: 35.40, mag: 5.2, place: "Sagami Bay, Japan" },
  { id: "z3", lon: 141.0, lat: 42.7, mag: 6.0, place: "Iburi, Hokkaido" }, { id: "z4", lon: 130.7, lat: 32.8, mag: 5.6, place: "Kumamoto, Japan" },
  { id: "z5", lon: 121.6, lat: 23.8, mag: 6.4, place: "Hualien, Taiwan" }, { id: "z6", lon: 125.0, lat: 7.0, mag: 6.8, place: "Mindanao, Philippines" },
  { id: "z7", lon: -177.9, lat: -21.2, mag: 6.6, place: "Tonga" }, { id: "z8", lon: 174.8, lat: -41.3, mag: 5.8, place: "Cook Strait, New Zealand" },
  { id: "z9", lon: -72.7, lat: -35.8, mag: 7.0, place: "Maule, Chile" }, { id: "z10", lon: -118.5, lat: 34.2, mag: 4.9, place: "Northridge, California" },
  { id: "z11", lon: -149.9, lat: 61.3, mag: 6.2, place: "Anchorage, Alaska" }, { id: "z12", lon: 160.0, lat: 54.0, mag: 6.9, place: "Kamchatka" },
];

// the plates' edges, roughly, as runs of [lon, lat] the zoo's many quakes fall along
const EDGES: [number, number][][] = [
  [[160, 54], [150, 46], [142, 38], [140, 33], [131, 31], [122, 24], [125, 12], [127, 3], [120, -8], [105, -7], [95, 3], [94, 12]],
  [[-152, 58], [-170, 52], [178, 51], [165, 55]], [[-125, 49], [-124, 41], [-117, 33], [-105, 19], [-93, 15], [-85, 11], [-80, 5]],
  [[-80, -2], [-77, -12], [-71, -20], [-71, -30], [-73, -38], [-75, -46]], [[-176, -15], [-176, -22], [-178, -30], [178, -38], [174, -42]],
  [[148, -6], [156, -8], [166, -15], [168, -20]], [[45, 37], [52, 32], [60, 30], [72, 36], [85, 29], [97, 26]], [[20, 38], [28, 36], [38, 39]],
  [[-30, 60], [-28, 40], [-14, 0], [-12, -40]], [[30, -5], [36, 0], [40, 12]],
];
/** 22,202 made-up earthquakes along the plates' edges, as many as the dex's own kind has: seeded, so the
 *  same on every load; where quakes are, not real ones */
export function zooManyQuakes(n = 22202): { id: string; lon: number; lat: number; label: string }[] {
  const r = seeded(22202), out: { id: string; lon: number; lat: number; label: string }[] = [];
  const gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  for (let i = 0; i < n; i++) {
    const e = EDGES[Math.floor(r() * EDGES.length)]!, s = Math.floor(r() * (e.length - 1)), t = r();
    let lon = e[s]![0] + (e[s + 1]![0] - e[s]![0]) * t, lat = e[s]![1] + (e[s + 1]![1] - e[s]![1]) * t;
    if (Math.abs(e[s + 1]![0] - e[s]![0]) > 180) lon = e[s]![0];
    lon += gauss() * 1.2; lat += gauss() * 1.0;
    lon = ((lon + 540) % 360) - 180; lat = Math.max(-85, Math.min(85, lat));
    const mag = Math.round((4.5 - Math.log(1 - r() * 0.999) * 0.45) * 10) / 10;
    out.push({ id: `m${i + 1}`, lon: Math.round(lon * 100) / 100, lat: Math.round(lat * 100) / 100, label: `M${mag.toFixed(1)}` });
  }
  return out;
}

/** A made-up typhoon's track for the zoo's map layers: fixes six hours apart, its wind in knots */
export const ZOO_TRACK: { lon: number; lat: number; v: number; time: string }[] = [
  [140.2, 12.1, 35], [139.1, 13.0, 45], [137.9, 14.2, 60], [136.8, 15.6, 75], [135.9, 17.1, 95], [135.3, 18.8, 115], [135.1, 20.6, 130],
  [135.4, 22.5, 120], [136.2, 24.4, 105], [137.6, 26.6, 90], [139.4, 29.0, 75], [141.9, 31.9, 60], [145.2, 35.2, 45],
].map(([lon, lat, v], i) => ({ lon: lon!, lat: lat!, v: v!, time: `${String(10 + Math.floor((i * 6) / 24)).padStart(2, "0")} Sep ${String((i * 6) % 24).padStart(2, "0")}:00 UTC` }));
/** two made-up areas: a warning box and a swath around the track's strongest stretch */
export const ZOO_AREAS: { id: string; rings: [number, number][][]; tone: "alert" | "ochre" }[] = [
  { id: "warn", tone: "alert", rings: [[[131, 27], [137, 27], [139, 33], [133, 34], [131, 27]]] },
  { id: "swath", tone: "ochre", rings: [[[133.4, 16.5], [137.6, 16.2], [137.2, 22.8], [138.4, 26.5], [134.2, 26.9], [133.0, 22.6], [133.4, 16.5]]] },
];

/** The made-up typhoon's series for the zoo's plot: wind (kt) and pressure (hPa) six-hourly, one fix missing */
export function zooTyphoonSeries(): { t: number; wind: number | null; pres: number | null }[] {
  const t0 = Date.UTC(2026, 8, 10);
  return ZOO_TRACK.map((f, i) => ({ t: t0 + i * 6 * 3_600_000, wind: i === 7 ? null : f.v, pres: i === 7 ? null : Math.round(1010 - f.v * 0.62) }));
}
/** 2,400 made-up hourly sea levels (m): two tides a day, a spring-neap fortnight, a surge */
export function zooSeaLevel(): { t: number; v: number }[] {
  const t0 = Date.UTC(2026, 7, 1), r = seeded(2400);
  return Array.from({ length: 2400 }, (_, h) => {
    const days = h / 24, tide = Math.cos((2 * Math.PI * h) / 12.42) * (1 + 0.35 * Math.cos((2 * Math.PI * days) / 14.77));
    const surge = Math.exp(-(((days - 70) / 1.5) ** 2)) * 0.9;
    return { t: t0 + h * 3_600_000, v: Math.round((tide + surge + (r() - 0.5) * 0.08) * 1000) / 1000 };
  });
}

/** 400 made-up planets, a period (days) and a radius (Earth radii) each, for the zoo's scatter */
export function zooPlanets(): { id: string; name: string; period: number; radius: number }[] {
  const r = seeded(51);
  return Array.from({ length: 400 }, (_, i) => {
    const period = 10 ** (-0.3 + r() * 3.3), hot = period < 5 && r() < 0.3;
    const radius = hot ? 8 + r() * 10 : 10 ** (-0.25 + r() * r() * 1.4);
    return { id: `p${i + 1}`, name: `Zoo-${100 + i} b`, period: Math.round(period * 100) / 100, radius: Math.round(radius * 100) / 100 };
  });
}

/** A made-up knowledge graph for the zoo's network graph: 40 datasets, 70 findings, 60 papers and 30 metrics,
 *  each finding drawn from a dataset or two and measured by a metric, each paper supporting or contradicting findings */
export function zooGraph(): { nodes: { id: string; label: string; type: string; sub?: string }[]; edges: { from: string; to: string; verdict: string }[] } {
  const r = seeded(248), pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]!;
  const kinds = ["Earthquakes", "Tornadoes", "Floods", "Wildfires", "Tsunamis", "Hail", "Solar flares", "Sea level", "Drought", "Lightning"];
  const nodes: { id: string; label: string; type: string; sub?: string }[] = [], edges: { from: string; to: string; verdict: string }[] = [];
  const ds = Array.from({ length: 40 }, (_, i) => ({ id: `d${i}`, label: `${kinds[i % kinds.length]} ${["catalogue", "reports", "gauges", "survey"][Math.floor(i / 10)]}`, type: "dataset" }));
  const ms = Array.from({ length: 30 }, (_, i) => ({ id: `m${i}`, label: ["Count a year", "Median size", "Lead time", "Gap in years", "Share recorded", "Peak height"][i % 6] + ` ${Math.floor(i / 6) + 1}`, type: "metric" }));
  const fs = Array.from({ length: 70 }, (_, i) => ({ id: `f${i}`, label: `Finding ${i + 1}`, type: "finding", sub: "Made up for the zoo" }));
  const ps = Array.from({ length: 60 }, (_, i) => ({ id: `p${i}`, label: `Paper ${String.fromCharCode(65 + (i % 26))}${Math.floor(i / 26) + 1}`, type: "paper" }));
  nodes.push(...ds, ...ms, ...fs, ...ps);
  for (const f of fs) {
    edges.push({ from: f.id, to: pick(ds).id, verdict: "uses" });
    if (r() < 0.5) edges.push({ from: f.id, to: pick(ds).id, verdict: "uses" });
    edges.push({ from: f.id, to: pick(ms).id, verdict: "uses" });
  }
  for (const p of ps) for (let k = 0; k < 1 + Math.floor(r() * 3); k++) edges.push({ from: p.id, to: pick(fs).id, verdict: r() < 0.78 ? "supports" : "contradicts" });
  const seen = new Set<string>();
  return { nodes, edges: edges.filter((e) => { const k = `${e.from}>${e.to}`; if (seen.has(k)) return false; seen.add(k); return true; }) };
}
