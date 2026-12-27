// Themes: the colours the whole app is drawn with, the text size and the reading font. A theme is
// a set of the kiosk tokens (kiosks/shared/kiosk.css), written into one <style id="tc-theme"> that
// sits after the app's layered styles and so wins over them. Thirteen built in (the kit's four and nine the apps
// brought, offered in every app), any number built by the reader (/theme), kept on the device and on the account, and
// shared as a link.
//
// Nothing a theme carries reaches the page except six-digit hex colours, a zoom between 0.8 and 2
// and one of two font words: a shared link is untrusted input and is checked field by field.
// A theme whose text would be too faint to read cannot be saved, kept or shared (a primary reader
// has low vision): see checks().
import { holdZoom } from "./viewport";
import { useSyncExternalStore } from "react";
import { app, key } from "../app";
import { definePref } from "./prefs";
import { accentVars, kindVars } from "./kinds";

import type { Colors, Edge, EdgeKind, MenuColors, Theme, TokenId, TokenInfo } from "./theme-types";
export type { Colors, Edge, EdgeKind, MenuColors, Theme, TokenId, TokenInfo } from "./theme-types";

/** What each colour paints. `core` ones are shown first in the builder; the rest under More. */
export const TOKENS: TokenInfo[] = [
  { id: "ground", label: "Page", what: "the page behind everything", core: true, vars: ["--ground"] },
  { id: "sheet", label: "Panels", what: "panels, cards, the header and the menu", core: true, vars: ["--sheet"] },
  { id: "ink", label: "Text", what: "headings, labels and buttons", core: true, vars: ["--ink"] },
  { id: "mute", label: "Quiet text", what: "small labels, dates and notes", core: true, vars: ["--mute"] },
  { id: "brand", label: "Brand", what: "the name in the header, the Menu button, links in the menu", core: true, vars: ["--brand", "--c1"] },
  { id: "brandBg", label: "Footer", what: "the footer and its edge", core: true, vars: ["--brand-bg"] },
  { id: "onInk", label: "Footer text", what: "text on the footer", core: true, vars: ["--on-brand"] },
  { id: "line", label: "Lines", what: "borders and rules", core: true, vars: ["--line"] },
  { id: "ink2", label: "Body text", what: "paragraphs", core: false, vars: ["--ink2"] },
  { id: "tint", label: "Highlight", what: "notices and the fill under a hovered button", core: false, vars: ["--tint"] },
  { id: "onInkMute", label: "Footer quiet text", what: "the build line in the footer", core: false, vars: ["--on-brand-mute"] },
  { id: "alert", label: "Warning", what: "error messages", core: false, vars: ["--alert"] },
  { id: "mapSea", label: "Map sea", what: "water on the maps", core: false, vars: ["--map-sea"] },
  { id: "mapLand", label: "Map land", what: "land on the maps", core: false, vars: ["--map-land"] },
  { id: "mapLine", label: "Map coast", what: "coastlines on the maps", core: false, vars: ["--map-line"] },
];
const IDS = TOKENS.map((t) => t.id);

// The chart series are not editable: they are validated palettes (the dataviz checker, all pairs:
// colour-blind separation, lightness band, 3:1 on the surface), one for light panels, one for dark.
const SERIES = {
  light: { "--series1": "#2f55a4", "--c2": "#b8741a", "--c3": "#138a72", "--c0": "#7f8b96", "--deep": "#112658" },
  dark: { "--series1": "#6a92e8", "--c2": "#c7852c", "--c3": "#2ba687", "--c0": "#8a96a2", "--deep": "#c9d8f7" },
};

const ORDER: TokenId[] = ["ground", "sheet", "ink", "ink2", "mute", "line", "tint", "brand", "brandBg", "onInk", "onInkMute", "alert", "mapSea", "mapLand", "mapLine"];
const c = (s: string): Colors => Object.fromEntries(ORDER.map((id, i) => [id, "#" + s.split(" ")[i]])) as Colors;
//                       ground sheet  ink    ink2   mute   line   tint   brand  brandBg onInk onInkMute alert mapSea mapLand mapLine
export const BUILT_IN: Theme[] = [
  { id: "paper", name: "Paper", colors: c("e2e7eb f7f9fa 16202b 2a3542 5b6774 c6cdd3 e3e8f2 112658 112658 eef1f4 a9b3bd b3261e dbe7f3 f4f1ea 8a8f98") },
  { id: "night", name: "Night", colors: c("0f1620 18222e e8edf2 cdd6df 9aa8b5 34414f 22324a 9db8f2 0a1633 eef1f4 a9b3bd ff8a7a 142233 2a3644 6b7888") },
  { id: "bold-light", name: "Bold light", colors: c("ffffff eeeeee 000000 000000 2b2b2b 000000 fff2a8 0a1633 000000 ffffff e0e0e0 a0001a e8f0ff ffffff 000000") },
  { id: "bold-dark", name: "Bold dark", colors: c("000000 141414 ffffff ffffff d6d6d6 ffffff 3a3200 ffd400 000000 ffffff d6d6d6 ff8a7a 0a1a33 1e1e1e ffffff") },
  // The apps' own themes, offered in every app. Each keeps the id it had in its app, so a reader's pick carries over
  // and the app's own copy (theme.extra, same id) gives way to this one. Where they came from: Cyan and Cyan paper an
  // app's, Night and lime an app's, Ember an app's, Black and yellow an app's, Datasheet and Instrument an app's, Cream
  // and Warm night an app's.
  { id: "cyan", name: "Cyan", colors: c("13161a 1d2125 f1eeea dcd9d3 a0a5ab 31363b 132b2c 00f4fe 005256 f1eeea b9dcde ff8a7a 0e1f20 1d2125 6f7a80") },
  { id: "cyan-paper", name: "Cyan paper", colors: c("f8f5f1 fdfcf9 1d2227 2b3136 5e646a dcd9d3 d7f2f3 005256 005256 f1eeea b9dcde b3261e d9eef0 f4f1ea 8a8f98") },
  // the edge in the app's own colour where the app drew it so (Theme.edge): Lime on an app's, Ocean on an app's two.
  // The colour alone,: the kind is the app's. An app's two have no wave, no line and no fade (its footer meets the page
  // plain) its Menu colours are an app's own: the night surface for the panel, continuous with the header, Lime for the
  // mark; worked out from the theme the panel came out a Lime tint, and the app overrode it in CSS
  { id: "nightlime", name: "Night and lime", colors: c("13161a 1d2125 f1eeea f1eeea a0a5ab 31363b 1e2a1c 3ffe00 1d2125 f1eeea a0a5ab ff8a7a 0f1215 1d2125 6b7178"),
    menu: { bg: "#1d2125", ink: "#f1eeea", quiet: "#a0a5ab", mark: "#3ffe00" }, edge: { color: "#3ffe00" } },
  { id: "ember", name: "Ember", colors: c("0d0b09 19140f f1eae0 d8cfc3 a89c8e 3b3027 322318 ff8505 0d0b09 f1eae0 a89c8e ff7a66 120f0c 1f1813 6f635a") },
  { id: "astro", name: "Black and yellow", colors: c("0b0d12 141821 e8e6df d6d3cb 9aa0ad 262c39 1f2433 f2c14e 0b0d12 e8e6df 9aa0ad ef7d6b 0f1620 1a2130 6b7888") },
  { id: "datasheet", name: "Datasheet", colors: c("e8e5dd f4f2ec 16150f 2b2a25 5e5b55 cfcbc0 ddedef 1a5a61 131311 e9e6de 9a9791 8e3d1c ddedef f4f2ec 8c8a85"), edge: { color: "#5fb8c0" } },
  { id: "instrument", name: "Instrument", colors: c("0b0b0a 1e1d1a e9e6de d6d3cb 9a9791 34322c 15312f 5fb8c0 131311 e9e6de 9a9791 e08a5e 0b1a1c 1e1d1a 6e6b66"), edge: { color: "#5fb8c0" } },
  // their Menu colours are an app's: the ink panel on Cream, the sheet raised a step on Warm night
  { id: "warm-paper", name: "Cream", colors: c("f4ede1 fbf7f0 1e1c19 1e1c19 625b52 d8cfbf f1dcd6 a9533a 1e1c19 f4ede1 ada498 a9533a bfe2dc f4ede1 6e5e14"),
    menu: { bg: "#1e1c19", ink: "#f4ede1", quiet: "#ada498", mark: "#f1dcd6" }, edge: { kind: "none" } },
  { id: "warm-night", name: "Warm night", colors: c("1c1a17 282521 f4ede1 f4ede1 ada498 3c3833 3d2a27 f0937a 1c1a17 f4ede1 ada498 f0937a 22201d 2b2825 8a8176"),
    menu: { bg: "#36332e", ink: "#f4ede1", quiet: "#ada498", mark: "#f0937a" }, edge: { kind: "none" } },
];

/** The themes on offer: the kit's (its four and the apps' it took in), then the app's own (defineApp: theme.extra),
 *  each one readable. */
let offered: Theme[] | null = null;
export function builtIn(): Theme[] {
  if (!offered) {
    offered = [...BUILT_IN];
    for (const t of app().theme?.extra ?? []) {
      const clean = cleanTheme(t);
      // an app's copy of a theme the kit has (the same id) gives way to the kit's, so /theme lists it once
      if (offered.some((x) => x.id === t.id)) continue;
      if (clean && readable(clean)) offered.push({ ...clean, id: t.id });
      else console.error(`theme "${t.id}" dropped: ${clean ? "its text would be too faint (checks())" : "not a theme"}`);
    }
  }
  return offered;
}

export type Read = "serif" | "sans";
export interface ThemeState {
  /** a built-in id, a custom id, or "auto" (the chosen pair's light or dark one, following the device) */
  pick: string;
  /** the pair Light, Device and Dark choose within (defineApp: theme.pairs), by its light theme's id; unset: the
   *  pair the pick belongs to, else the app's own (theme.light and theme.dark) */
  pair?: string;
  zoom: number;
  read: Read;
  custom: Theme[];
}
/** the text size a reader starts at: the app's (defineApp theme.zoom), else 1 */
export const defaultZoom = (): number => clampZoom(app().theme?.zoom ?? 1);
const DEFAULT = (): ThemeState => ({ pick: app().theme?.default ?? "paper", zoom: defaultZoom(), read: "serif", custom: [] });
export const MAX_CUSTOM = 12;
export const ZOOM = { min: 0.8, max: 2 };   // below 100%

// ---------------------------------------------------------------- colour arithmetic (WCAG 2)
const lum = (hex: string) => {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
};
export const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
export const isDark = (t: Theme) => lum(t.colors.sheet) < 0.18;
const HEX = /^#[0-9a-f]{6}$/i;

/** A solid button's fill (controls.css .btn.solid): `p` of the ink mixed into the panels' colour, as CSS
 *  color-mix(in srgb) draws it. 0.14 at rest, 0.22 hovered or focused, 0.28 pressed. */
export function solidFill(t: Theme, p: number): string {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const a = rgb(t.colors.ink), b = rgb(t.colors.sheet);
  return "#" + a.map((x, i) => Math.round(x * p + b[i] * (1 - p)).toString(16).padStart(2, "0")).join("");
}

/** A text link's colour: the theme's own `link` when it names one, else its brand. One colour for every link
 *  in running text, so a reader can tell by sight what goes somewhere; checked on panels and on the page. */
export function link(t: Theme): string {
  return typeof t.link === "string" && /^#[0-9a-f]{6}$/i.test(t.link) ? t.link : t.colors.brand;
}
export interface Check { id: string; what: string; ratio: number; need: number; ok: boolean }
/** Every pairing a reader depends on, and the contrast it needs. All must pass to save or keep. */
export function checks(t: Theme): Check[] {
  const k = t.colors, s = SERIES[isDark(t) ? "dark" : "light"];
  const pairs: [string, string, string, string, number][] = [
    ["inkSheet", "Text on panels", k.ink, k.sheet, 7],
    ["inkGround", "Text on the page", k.ink, k.ground, 7],
    ["ink2Sheet", "Body text on panels", k.ink2, k.sheet, 7],
    ["muteSheet", "Quiet text on panels", k.mute, k.sheet, 4.5],
    ["muteGround", "Quiet text on the page", k.mute, k.ground, 4.5],
    ["ink2Tint", "Body text on a highlight", k.ink2, k.tint, 4.5],
    ["inkTint", "Text on a highlight", k.ink, k.tint, 4.5],
    ["inkSolid", "Text on a solid button, pressed (the deepest fill)", k.ink, solidFill(t, 0.28), 4.5],
    ["brandSheet", "Brand on panels", k.brand, k.sheet, 4.5],
    ["brandGround", "Brand on the page", k.brand, k.ground, 4.5],
    ["linkSheet", "A link on panels", link(t), k.sheet, 4.5],
    ["linkGround", "A link on the page", link(t), k.ground, 4.5],
    ["menuInk", "Text in the Menu", menu(t).ink, menu(t).bg, 4.5],
    ["menuQuiet", "Quiet text in the Menu", menu(t).quiet, menu(t).bg, 4.5],
    ["menuMark", "The Menu's mark for where you are", menu(t).mark, menu(t).bg, 3],
    ["footerText", "Footer text on the footer", k.onInk, k.brandBg, 4.5],
    ["footerQuiet", "Footer quiet text on the footer", k.onInkMute, k.brandBg, 4.5],
    ["actionInk", "An action button's icon on its face", actionColors(t).ink, actionColors(t).ground, 3],
    ["actionAccent", "An action button's accent (where you are, the focus ring) on its face", actionColors(t).accent, actionColors(t).ground, 3],
    ["markBody", "The bio mark on the footer", footMark(t).body, k.brandBg, 3],
    ["markDot", "The bio mark's dot on the footer", footMark(t).dot, k.brandBg, 3],
    ["alertSheet", "Warnings on panels", k.alert, k.sheet, 4.5],
    ["alertGround", "Warnings on the page", k.alert, k.ground, 4.5],   // read the other way too: tc-hold's text in --sheet on its --alert fill
    ["chartBlue", "Chart blue on panels", s["--series1"], k.sheet, 3],
    ["chartOchre", "Chart ochre on panels", s["--c2"], k.sheet, 3],
    ["chartTeal", "Chart teal on panels (and the focus ring)", s["--c3"], k.sheet, 3],
  ];
  return pairs.map(([id, what, a, b, need]) => { const ratio = contrast(a, b); return { id, what, ratio, need, ok: ratio >= need }; });
}
export const readable = (t: Theme) => checks(t).every((x) => x.ok);

// ---------------------------------------------------------------- validation (shared links, storage)
function cleanColors(x: unknown, base: Colors): Colors | null {
  if (!x || typeof x !== "object") return null;
  const out = { ...base };
  for (const [key, v] of Object.entries(x as Record<string, unknown>)) {
    if (!IDS.includes(key as TokenId)) continue;
    const hex = typeof v === "string" ? (v.startsWith("#") ? v : "#" + v) : "";
    if (!HEX.test(hex)) return null;
    out[key as TokenId] = hex.toLowerCase();
  }
  return out;
}
/** A theme's own Menu colours, all four six-digit hex, or nothing. */
function cleanMenu(x: unknown): MenuColors | undefined {
  if (!x || typeof x !== "object") return undefined;
  const o = x as Record<string, unknown>, out: Record<string, string> = {};
  for (const k of ["bg", "ink", "quiet", "mark"]) {
    const v = typeof o[k] === "string" ? (o[k] as string).toLowerCase() : "";
    if (!HEX.test(v)) return undefined;
    out[k] = v;
  }
  return out as unknown as MenuColors;
}
/** A theme's own edge: one of the three kinds, and a six-digit hex colour or none; anything else is no edge (the wave). */
function cleanEdge(x: unknown): Edge | undefined {
  if (!x || typeof x !== "object") return undefined;
  const o = x as Record<string, unknown>;
  const kind = o.kind === "wave" || o.kind === "line" || o.kind === "none" ? o.kind : o.kind === undefined ? undefined : null;
  if (kind === null) return undefined;
  const color = typeof o.color === "string" ? o.color.toLowerCase() : "";
  const colored = kind !== "none" && HEX.test(color);
  if (!kind && !colored) return undefined;
  return { ...(kind ? { kind } : {}), ...(colored ? { color } : {}) };
}
const cleanName = (x: unknown) => (typeof x === "string" ? [...x].filter((ch) => ch >= " " && ch !== "<" && ch !== ">").join("").trim().slice(0, 40) : "") || "Untitled";
export function cleanTheme(x: unknown): Theme | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const colors = cleanColors(o.colors, BUILT_IN[0].colors);
  if (!colors) return null;
  const id = typeof o.id === "string" && /^c-[a-z0-9]{1,16}$/.test(o.id) ? o.id : newId();   // a reader's theme; an app's keeps its own id (builtIn)
  const menu = cleanMenu(o.menu);
  const edge = cleanEdge(o.edge);
  const lk = typeof o.link === "string" && /^#[0-9a-f]{6}$/i.test(o.link) ? o.link.toLowerCase() : undefined;
  return { id, name: cleanName(o.name), colors, ...(menu ? { menu } : {}), ...(edge ? { edge } : {}), ...(lk ? { link: lk } : {}) };
}
function clampZoom(z: unknown) { const n = Number(z); return Number.isFinite(n) ? Math.min(ZOOM.max, Math.max(ZOOM.min, Math.round(n * 10) / 10)) : 1; }
/** What is kept: as cleanState, but a pick this app does not offer is kept as it is, since another app on the kit
 *  may (its own theme); here it shows as this app's default and is not written over until the reader picks again. */
function keepState(x: unknown): ThemeState | undefined {
  if (!x || typeof x !== "object") return undefined;
  const pick = (x as Record<string, unknown>).pick;
  const pair = (x as Record<string, unknown>).pair;
  return { ...cleanState(x), ...(typeof pick === "string" && /^[a-z0-9-]{1,40}$/.test(pick) ? { pick } : {}),
    ...(typeof pair === "string" && /^[a-z0-9-]{1,40}$/.test(pair) ? { pair } : {}) };
}
export function cleanState(x: unknown): ThemeState {
  if (!x || typeof x !== "object") return DEFAULT();
  const o = x as Record<string, unknown>;
  const custom = Array.isArray(o.custom) ? o.custom.map(cleanTheme).filter((t): t is Theme => !!t).slice(0, MAX_CUSTOM) : [];
  const pick = typeof o.pick === "string" && (o.pick === "auto" || builtIn().some((t) => t.id === o.pick) || custom.some((t) => t.id === o.pick)) ? o.pick : DEFAULT().pick;
  const pair = typeof o.pair === "string" && pairs().some((p) => p.light.id === o.pair) ? o.pair : undefined;
  return { pick, zoom: o.zoom == null ? defaultZoom() : clampZoom(o.zoom), read: o.read === "sans" ? "sans" : "serif", custom, ...(pair ? { pair } : {}) };
}
export function newId() { return "c-" + Math.random().toString(36).slice(2, 10); }

// ---------------------------------------------------------------- the store The reader's on every app on the kit:
// the pick, the size, the type and their own themes. Kept in this browser as <prefix>:theme, as before; null until
// they choose, so each app shows its default.
const kept = definePref<ThemeState | null>({ key: "theme", scope: "fleet", fallback: null, local: "theme", check: keepState });
const CSS_KEY = () => key("theme-css");   // what index.html's first script paints before the app loads
// read on first use, not at import: the app's config (the default pick) may not be defined yet
let state0: ThemeState | null = null;
const state = (): ThemeState => { if (!state0) state0 = cleanState(kept.get()); return state0; };
// a change from here, another tab, or the account (another app)
kept.subscribe(() => { state0 = null; apply(); emit(); });
/** A theme on show but not chosen: the builder's draft, or a shared link being tried. */
let preview: Theme | null = null;
const subs = new Set<() => void>();
function emit() { subs.forEach((f) => f()); }

export function useTheme() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, state, state);   // the same on a server (a page baked into HTML)
}
export const themeState = () => state();

const dark = () => matchMedia("(prefers-color-scheme: dark)").matches;
/** does this device ask for dark (the header's mode button reads it) */
export const deviceDark = dark;
export function byId(id: string): Theme | undefined { return builtIn().find((t) => t.id === id) ?? state().custom.find((t) => t.id === id); }
export interface ThemePair { name: string; light: Theme; dark: Theme }
const offeredId = (id?: string) => (id ? builtIn().find((x) => x.id === id) : undefined);
/** The pairs the app offers (defineApp: theme.pairs), each a light and a dark theme under one name; a pair
 *  naming a theme that is not on offer is left out. Without pairs, one: theme.light and theme.dark, or Paper and Night. */
export function pairs(): ThemePair[] {
  const t = app().theme;
  const named = (t?.pairs ?? []).flatMap((p) => { const light = offeredId(p.light), dark = offeredId(p.dark); return light && dark ? [{ name: p.name, light, dark }] : []; });
  if (named.length) return named;
  return [{ name: "", light: offeredId(t?.light) ?? BUILT_IN[0], dark: offeredId(t?.dark) ?? BUILT_IN[1] }];
}
/** The pair in force: the one the reader chose, else the one their pick belongs to, else the app's own (theme.light
 *  and theme.dark, else its first pair). What "auto" follows the device between, and what Light and Dark pick. */
export function pair(st: ThemeState = state()): ThemePair {
  const all = pairs(), t = app().theme;
  return all.find((p) => p.light.id === st.pair) ?? all.find((p) => p.light.id === st.pick || p.dark.id === st.pick)
    ?? all.find((p) => p.light.id === t?.light && p.dark.id === t?.dark) ?? all[0];
}
/** Choose a pair, keeping Light, Device or Dark as it was (Light when the pick was some other theme). */
export function setPair(lightId: string) {
  const p = pairs().find((x) => x.light.id === lightId);
  if (!p) return;
  const m = mode();
  setTheme({ pair: p.light.id, pick: m === "auto" ? "auto" : m === "dark" ? p.dark.id : p.light.id });
}
/** Which of Light, Device and Dark the pick is, or null for any other theme (Ember, one of the reader's own). */
export function mode(pick = state().pick): "light" | "dark" | "auto" | null {
  if (pick === "auto") return "auto";
  const p = pair();
  return pick === p.light.id ? "light" : pick === p.dark.id ? "dark" : null;
}
/** Light, Device or Dark, as the header and the Menu offer them: the pair's light one, "auto", the pair's dark one. */
export function setMode(m: "light" | "dark" | "auto") {
  const p = pair();
  setTheme({ pair: p.light.id, pick: m === "auto" ? "auto" : p[m].id });
}

/** The theme in force: the preview if one is on show, else the pick (auto resolved to the app's pair). */
export function current(): Theme {
  if (preview) return preview;
  if (state().pick === "auto") return dark() ? pair().dark : pair().light;
  return byId(state().pick) ?? BUILT_IN[0];
}

export function setTheme(p: Partial<ThemeState>) {
  kept.set(keepState({ ...(kept.get() ?? state()), ...p })!);   // a pick only another app offers stays, unless p picks
}
export function setPreview(t: Theme | null) { preview = t; apply(); }

const SANS = `"Avenir Next","Gill Sans","Gill Sans MT",Calibri,"Segoe UI","Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans CJK JP",system-ui,sans-serif`;

/** The footer's wave, drawn in the theme's own footer colour with the crest along it (a data URI cannot read a CSS
 *  variable). */
function wave(fill: string, crest: string) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='120' height='14' viewBox='0 0 120 14'><path d='M0 8C20 2 40 2 60 8S100 14 120 8V14H0Z' fill='${fill}'/><path d='M0 8C20 2 40 2 60 8S100 14 120 8' fill='none' stroke='${crest}' stroke-width='2'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
/** The duck bill's yellow, the wave's crest unless a theme says otherwise. */
export const CREST = "#f9c310";
/** The edge of a theme that sets none: the app's (defineApp theme.edge), else a straight line. */
export function defaultEdge(): Edge { return app().theme?.edge ?? { kind: "line" }; }
/** A theme's edge filled in from the app's: its own when it says a kind; a colour alone rides the app's kind (v0.3.79,
 *  how the built-ins carry their apps' colours); nothing, the app's edge whole. The kind is always set in the answer. */
export function themeEdge(t: Theme): Edge {
  if (t.edge?.kind) return t.edge;
  const d = defaultEdge();
  return { kind: d.kind ?? "line", ...(t.edge?.color ?? d.color ? { color: t.edge?.color ?? d.color } : {}) };
}
/** Where the page meets the footer, resolved: the kind, and the crest's or the line's colour (none for `none`). */
export function edge(t: Theme): { kind: EdgeKind; color: string } {
  const e = themeEdge(t), kind = e.kind ?? "line";
  return { kind, color: kind === "none" ? "" : e.color ?? (kind === "wave" ? CREST : t.colors.line) };
}

/** `a` moved toward `b` by `k` (0 to 1), in sRGB: near enough for a quiet shade of a colour. */
const mix = (a: string, b: string, k: number) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");

/** Text on an ink panel (kiosk.css's `.ink`, the chart tooltip, an app's badge): the panels' colour, which every theme
 *  holds at 7:1 or better against its ink, and a quiet shade of it at 4.5:1 or better. The theme's own Footer text
 * (`--on-brand`) is for the footer's ground; it painted the ink panels too, and a dark theme (Night, an
 *  app's) whose ink is light drew them light on light. */
export function onInk(t: Theme): { text: string; mute: string } {
  const { sheet, ink } = t.colors;
  for (const k of [0.4, 0.35, 0.3, 0.25, 0.2, 0.15, 0.1]) { const m = mix(sheet, ink, k); if (contrast(m, ink) >= 4.5) return { text: sheet, mute: m }; }
  return { text: sheet, mute: sheet };
}

/** The Menu's colours: the theme's own when it sets them (Theme.menu). Else a dark brand (Paper's navy) is the panel
 *  itself, in the panels' colour, as the pressed Menu button it hangs from; a mid-dark one (a rust, a burnt orange) on
 *  a light theme gives way to the ink panel. A bright one (Cyan, Night and lime, Ember: a dark theme's glow) would be a slab
 *  of neon the size of the menu, so there the panel is the panels' colour tinted with the brand, in the theme's text,
 * and the brand marks the current door and page. The quiet text steps toward the text colour until it reads at 4.5:1. tc-doors and the Menu button read
 *  these as --menu-bg, --menu-ink, --menu-quiet and --menu-mark. */
export function menu(t: Theme): MenuColors {
  if (t.menu) return t.menu;   // the theme's own (Cream and Warm night here)
  const { sheet, brand, ink, mute } = t.colors;
  const lightTheme = lum(sheet) >= lum(ink);
  // the brand is the panel only when it reads nearly as text does against the panels (6:1: Paper's navy, Datasheet's
  // and Cyan paper's teals); a mid-dark one (a burnt orange, a rust) made a slab of it, so a light theme then takes the
  // ink panel, as the pressed Menu button would be
  const solid = lum(brand) < lum(sheet) && contrast(sheet, brand) >= 6;
  const inkPanel = !solid && lightTheme;
  const bg = solid ? brand : inkPanel ? ink : mix(sheet, brand, 0.07), text = solid || inkPanel ? sheet : ink;
  const from = solid ? mix(sheet, brand, 0.2) : inkPanel ? mix(sheet, ink, 0.3) : mute;
  let quiet = text;
  for (const k of [0, 0.25, 0.5, 0.75]) { const m = mix(from, text, k); if (contrast(m, bg) >= 4.5) { quiet = m; break; } }
  // where you are: the focus teal on a dark panel, else the duck's yellow, else the text (a teal or rust panel hides the teal)
  const mark = solid || inkPanel ? [SERIES.light["--c3"], "#f9c310", text].find((c) => contrast(c, bg) >= 3) ?? text : brand;
  return { bg, ink: text, quiet, mark };
}

/** The bio mark's colours on the footer ("the primary theme color of the app"): the body is the brand
 *  where it shows 3:1 on the footer, else the footer's text; the dot is the brand's light tone, the brand mixed toward
 *  the footer's text until it shows 3:1 (the styleguide's main and light, its dot always the lighter). */
export function footMark(t: Theme): { body: string; dot: string } {
  const k = t.colors;
  const body = contrast(k.brand, k.brandBg) >= 3 ? k.brand : k.onInk;
  let dot = k.onInk;
  for (const f of [0.35, 0.5, 0.65, 0.8]) { const m = mix(k.brand, k.onInk, f); if (contrast(m, k.brandBg) >= 3 && m !== body) { dot = m; break; } }
  return { body, dot };
}

/** The action button's colours: the face is the footer's ground
 *  and the icon the footer's text, as a row of them stands on or near the footer; the rim a shade between the two (45%
 *  of the text, the colour the stylesheet mixes where a browser can); the accent (the icon where you are or pressed
 *  in, the bar under it, the focus ring) the focus teal where it shows 4.5:1 on the face (a navy face holds it at 3.4,
 *  too faint for a small icon), else the duck's yellow, else the brand, the first to show 3:1 and differ from the icon,
 *  and the icon's own colour where none does (the bar still marks it). */
export function actionColors(t: Theme): { ground: string; ink: string; rim: string; accent: string } {
  const k = t.colors, ground = k.brandBg, ink = k.onInk;
  const teal = SERIES[isDark(t) ? "dark" : "light"]["--c3"];
  const accent = contrast(teal, ground) >= 4.5 ? teal : ["#f9c310", k.brand].find((c) => c.toLowerCase() !== ink.toLowerCase() && contrast(c, ground) >= 3) ?? ink;
  return { ground, ink, rim: mix(ink, ground, 0.55), accent };
}

export function css(t: Theme, zoom = state().zoom, read = state().read): string {
  const vars: string[] = [];
  for (const tok of TOKENS) for (const v of tok.vars) vars.push(`${v}:${t.colors[tok.id]}`);
  const on = onInk(t);
  const m = menu(t);
  const fm = footMark(t);
  vars.push(`--foot-mark:${fm.body}`, `--foot-mark-dot:${fm.dot}`);
  const ab = actionColors(t);
  vars.push(`--action-ground:${ab.ground}`, `--action-ink:${ab.ink}`, `--action-rim:${ab.rim}`, `--action-accent:${ab.accent}`);
  vars.push(`--link:${link(t)}`);
  // the app's kinds (lib/kinds.ts): each one's colour for this theme's darkness, --ink2 where it fails
  vars.push(...kindVars(app().kinds, t));
  // the stories' accents: the same on every theme, left out where one fails
  vars.push(...accentVars(app().accents));
  vars.push(`--on-ink:${on.text}`, `--on-ink-mute:${on.mute}`, `--menu-bg:${m.bg}`, `--menu-ink:${m.ink}`, `--menu-quiet:${m.quiet}`, `--menu-mark:${m.mark}`);
  for (const [v, val] of Object.entries(SERIES[isDark(t) ? "dark" : "light"])) vars.push(`${v}:${val}`);
  // the footer's edge (chrome.css .tc-foot::after and ::before): the wave, 14px tall; a 2px line; or nothing, the
  // fade above gone too
  const e = edge(t);
  if (e.kind === "wave") vars.push(`--wave:${wave(t.colors.brandBg, e.color)}`, "--edge-h:14px", "--edge-fade:36px");
  else if (e.kind === "line") vars.push(`--wave:linear-gradient(${e.color},${e.color})`, "--edge-h:2px", "--edge-fade:36px");
  else vars.push("--wave:none", "--edge-h:0px", "--edge-fade:0px");
  // the duck logo is drawn in navy: on a dark header it sits on a small plate of the logo's paper
  if (isDark(t)) vars.push("--logo-plate:#f4f5ef", "--logo-pad:2px");
  if (read === "sans") vars.push(`--serif:${SANS}`);
  // the text size, as a number the page's own styles can reckon with: something set against the zoom (a header that
  // keeps its size, a bar of the app's under it) is 1 / var(--zoom) of it
  vars.push(`--zoom:${zoom}`);
  return `:root{${vars.join(";")};color-scheme:${isDark(t) ? "dark" : "light"}}` + (zoom !== 1 ? `body{zoom:${zoom}}` : "");
}

export function apply() {
  const t = current(), text = css(t);
  let el = document.getElementById("tc-theme") as HTMLStyleElement | null;
  if (!el) { el = document.createElement("style"); el.id = "tc-theme"; }
  // always last in the head, so the theme's tokens win over every stylesheet's :root (an index.html from before paints
  // it in the head, ahead of the app's stylesheet)
  if (el !== document.head.lastElementChild) document.head.appendChild(el);
  el.textContent = text;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t.colors.sheet);
  document.documentElement.dataset.theme = t.id;   // so an app's CSS can key on the theme in force
  document.documentElement.dataset.scheme = isDark(t) ? "dark" : "light";
  if (!preview) try { localStorage.setItem(CSS_KEY(), text); } catch { /* no storage */ }
  window.dispatchEvent(new Event("tc:theme"));
}

let started = false;
/** Once, at start: paint the chosen theme and follow the device's light or dark setting for auto. */
export function startTheme() {
  if (started) return;
  started = true;
  holdZoom();   // No zoom on a field's focus on iOS (lib/viewport)
  apply();
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (state().pick === "auto") apply(); });
}

// ---------------------------------------------------------------- sharing
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (ch) => ch.charCodeAt(0)));

/** /theme?t=…: the name, the colours that differ from Paper (hex without the #), and the edge when the theme sets one. */
export function shareUrl(t: Theme): string {
  const diff: Record<string, string> = {};
  for (const id of IDS) if (t.colors[id] !== BUILT_IN[0].colors[id]) diff[id] = t.colors[id].slice(1);
  return `${location.origin}/theme?t=${b64(JSON.stringify({ n: t.name, c: diff, ...(t.edge ? { e: t.edge } : {}) }))}`;
}
export function fromShare(param: string): Theme | null {
  try {
    const o = JSON.parse(unb64(param)) as { n?: unknown; c?: unknown; e?: unknown };
    return cleanTheme({ name: o.n, colors: o.c ?? {}, edge: o.e });
  } catch { return null; }
}

/** Read one colour from the page, for canvases (the map). */
export function token(name: string, fallback: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}
