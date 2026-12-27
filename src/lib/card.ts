// The card schema. Two objects, one shape of card:
//
// - the **station**: what an app is, published by the app itself at build time as /card.json beside /seo.json (`kit
//   check` and `kit deploy` write it from app.yaml, src/app.config.ts, the git log and the kit tag pinned; the app
//   adds its own words and facts with defineApp({ card })). It carries every element world's station card and room
//   windows show today, so world and tinykit's Home can read one object instead of three.
// - the **post**: a thing an app shares onto its station (a run, a walk, a sprite, a reading, a theme), the way a
//   person posts to a feed: the share panel's "Share to World" fills one from the page and sends it to the account
//   service (POST /v1/me/posts, signed in), where world reads them back (GET /v1/posts).
//
// Both are cleaned on the way in and the way out with the same discipline as a shared theme link: a card from a
// site, a post from a browser and a row from the store are all untrusted input, checked field by field, and nothing
// reaches a page but plain strings of bounded length, six-digit hex colours, absolute https links and site paths.
import { inSite } from "./insite";
import { app } from "../app";
import { describe, pageAt } from "./seo";
import { io } from "./io";
import type { Family, Swatch } from "./atlas";

export type { Family, Swatch } from "./atlas";

/** the app's mark on its theme's ground, with its brand as the border: the plate on a card */
export interface Mark { light: string | null; dark: string | null; ground: string; brand: string }
/** one fact on a card: a label and a value, and when it was true if that matters */
export interface Fact { k: string; v: string; at?: string }
/** one of the app's own pages: a room behind the station (its page table, less the kit's six) */
export interface Room { path: string; title: string; kicker?: string; description?: string; picture?: string }
/** a picture on a card, with its size when known (the share picture is 1200 by 630) */
export interface Picture { src: string; w?: number; h?: number }
export interface Action { kind: "open"; label: string; href: string }

export interface Station {
  kind: "station";
  /** the app's id, as its manifest has it (app.yaml): what world and tinykit key the station by */
  id: string;
  name: string;
  /** the line under the title */
  what: string;
  /** a short line for the plate's kicker; world writes its own when absent */
  kicker?: string;
  /** what the app says of itself when the oriole lands */
  line?: string;
  site?: string;
  mark: Mark | null;
  /** the theme the app opens in, as a chip of it needs */
  theme: Swatch | null;
  family: Family | null;
  /** the kit fills three for every app: commits in 60 days, the last commit's day, the kit tag pinned; the app adds its own */
  facts: Fact[];
  actions: Action[];
  rooms: Room[];
  /** why there are no rooms, when there are none */
  roomsWhy?: string;
  /** where on the map, from the manifest (the host may ignore it) */
  order?: number;
  /** when this object was written, ISO */
  generated: string;
}

export interface Post {
  kind: "post";
  /** the store's id, once stored */
  id?: string;
  /** the station it belongs to: the app's id */
  app: string;
  /** when it was shared, ISO; the store sets it */
  at: string;
  title: string;
  line?: string;
  kicker?: string;
  picture?: Picture;
  facts?: Fact[];
  /** what it opens: the page it came from */
  href: string;
  /** who shared it: their handle on the app; the store sets it */
  by?: string;
  rooms?: Room[];
}

export type Card = Station | Post;

// ---------------------------------------------------------------- cleaning

const HEX = /^#[0-9a-f]{6}$/;
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const ISO = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/;

const str = (v: unknown, max: number): string | undefined => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const hex = (v: unknown): string | undefined => (typeof v === "string" && HEX.test(v.toLowerCase()) ? v.toLowerCase() : undefined);
/** an absolute https link (http on a local check), at most 2 KB */
export function link(v: unknown): string | undefined {
  if (typeof v !== "string" || v.length > 2048) return undefined;
  try { const u = new URL(v); return (u.protocol === "https:" || u.protocol === "http:") && u.host ? v : undefined; } catch { return undefined; }
}
/** a site path: starts with one slash, no scheme, at most 1 KB */
const path = (v: unknown): string | undefined => (typeof v === "string" && /^\/(?!\/)[^\s]{0,1023}$/.test(v) && inSite(v) ? v : undefined);   // lib/insite: not "/\host", which a browser reads as "//host"
const iso = (v: unknown): string | undefined => (typeof v === "string" && ISO.test(v) ? v : undefined);
const obj = (v: unknown): Record<string, unknown> | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const list = <T>(v: unknown, f: (x: unknown) => T | null, max: number): T[] =>
  Array.isArray(v) ? v.slice(0, max).map(f).filter((x): x is T => x !== null) : [];

export function cleanFact(v: unknown): Fact | null {
  const o = obj(v); if (!o) return null;
  const k = str(o.k, 60), val = str(o.v, 200);
  if (!k || !val) return null;
  const at = iso(o.at);
  return { k, v: val, ...(at ? { at } : {}) };
}

export function cleanRoom(v: unknown): Room | null {
  const o = obj(v); if (!o) return null;
  const p = path(o.path), title = str(o.title, 120);
  if (!p || !title) return null;
  const kicker = str(o.kicker, 80), description = str(o.description, 400), picture = link(o.picture) ?? path(o.picture);
  return { path: p, title, ...(kicker ? { kicker } : {}), ...(description ? { description } : {}), ...(picture ? { picture } : {}) };
}

export function cleanPicture(v: unknown): Picture | undefined {
  const o = obj(v); if (!o) return undefined;
  const src = link(o.src) ?? path(o.src); if (!src) return undefined;
  const w = typeof o.w === "number" && o.w > 0 && o.w <= 8192 ? Math.round(o.w) : undefined;
  const h = typeof o.h === "number" && o.h > 0 && o.h <= 8192 ? Math.round(o.h) : undefined;
  return { src, ...(w && h ? { w, h } : {}) };
}

export function cleanSwatch(v: unknown): Swatch | null {
  const o = obj(v); if (!o) return null;
  const id = str(o.id, 40), name = str(o.name, 60), ground = hex(o.ground), sheet = hex(o.sheet), ink = hex(o.ink), brand = hex(o.brand);
  if (!id || !name || !ground || !sheet || !ink || !brand) return null;
  return { id, name, ground, sheet, ink, brand, dark: typeof o.dark === "boolean" ? o.dark : isDark(ground) };
}

export function cleanFamily(v: unknown): Family | null {
  const o = obj(v); if (!o) return null;
  const name = str(o.name, 60), hue = str(o.hue, 40), hx = hex(o.hex);
  if (!name || !hue || !hx) return null;
  return { name, hue, hex: hx, page: link(o.page) ?? "", mark: link(o.mark) ?? path(o.mark) ?? null };
}

export function cleanMark(v: unknown): Mark | null {
  const o = obj(v); if (!o) return null;
  const ground = hex(o.ground), brand = hex(o.brand);
  if (!ground || !brand) return null;
  const light = link(o.light) ?? path(o.light) ?? null, dark = link(o.dark) ?? path(o.dark) ?? null;
  if (!light && !dark) return null;
  return { light, dark, ground, brand };
}

function cleanAction(v: unknown): Action | null {
  const o = obj(v); if (!o) return null;
  const label = str(o.label, 60), href = link(o.href);
  return o.kind === "open" && label && href ? { kind: "open", label, href } : null;
}

/** A station object, or null when `v` is not one. Every optional key is dropped when it does not hold. */
export function cleanStation(v: unknown): Station | null {
  const o = obj(v); if (!o || o.kind !== "station") return null;
  const id = str(o.id, 40), name = str(o.name, 80), what = str(o.what, 300), generated = iso(o.generated);
  if (!id || !ID.test(id) || !name || !what || !generated) return null;
  const kicker = str(o.kicker, 80), line = str(o.line, 300), site = link(o.site), roomsWhy = str(o.roomsWhy, 200);
  const order = typeof o.order === "number" && Number.isFinite(o.order) ? Math.round(o.order) : undefined;
  return {
    kind: "station", id, name, what, ...(kicker ? { kicker } : {}), ...(line ? { line } : {}), ...(site ? { site: site.replace(/\/$/, "") } : {}),
    mark: cleanMark(o.mark), theme: cleanSwatch(o.theme), family: cleanFamily(o.family),
    facts: list(o.facts, cleanFact, 20), actions: list(o.actions, cleanAction, 6), rooms: list(o.rooms, cleanRoom, 60),
    ...(roomsWhy ? { roomsWhy } : {}), ...(order !== undefined ? { order } : {}), generated,
  };
}

/** A post, or null when `v` is not one. */
export function cleanPost(v: unknown): Post | null {
  const o = obj(v); if (!o || o.kind !== "post") return null;
  const appId = str(o.app, 40), at = iso(o.at), title = str(o.title, 160), href = link(o.href);
  if (!appId || !ID.test(appId) || !at || !title || !href) return null;
  const id = str(o.id, 40), line = str(o.line, 400), kicker = str(o.kicker, 80), by = str(o.by, 60), picture = cleanPicture(o.picture);
  const facts = list(o.facts, cleanFact, 12), rooms = list(o.rooms, cleanRoom, 12);
  return {
    kind: "post", ...(id ? { id } : {}), app: appId, at, title, ...(line ? { line } : {}), ...(kicker ? { kicker } : {}), ...(picture ? { picture } : {}),
    ...(facts.length ? { facts } : {}), href, ...(by ? { by } : {}), ...(rooms.length ? { rooms } : {}),
  };
}

export const cleanCard = (v: unknown): Card | null => cleanStation(v) ?? cleanPost(v);

/** Is a ground colour dark? The same rule tinykit's badge uses for a theme chip. */
export function isDark(ground: string): boolean {
  const n = parseInt(ground.slice(1), 16);
  const lin = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255) < 0.5;
}

// ---------------------------------------------------------------- the browser's half: this app's station, and posting

let station: Promise<Station | null> | null = null;
/** This app's own station, from /card.json (written at build time); null where the build has not written one (a kit
 * or a dev server). Read once a page. */
export function readStation(): Promise<Station | null> {
  return (station ??= fetch("/card.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then(cleanStation).catch(() => null));
}

/** The post for a page of this app: its title and kicker from the page table, its line from the description, the
 *  picture the link shows, the link itself. `app` is the station's id. */
export function postFor(url: string, name: string, image: string, appId: string): Post {
  const u = new URL(url, location.origin);
  const h = describe(u.pathname, u.search), page = pageAt(u.pathname.length > 1 ? u.pathname.replace(/\/+$/, "") : "/");
  const pic = new URL(image, location.origin).href;
  const post: Post = { kind: "post", app: appId, at: new Date().toISOString(), title: name, href: u.href,
    picture: app().cards ? { src: pic, w: 1200, h: 630 } : { src: pic } };
  if (h.description) post.line = h.description.slice(0, 400);
  if (page?.kicker) post.kicker = page.kicker;
  return post;
}

export type Posted = { ok: true; post: Post } | { ok: false; why: "sign-in" | "no-station" | "no-route" | "refused" | "offline" };

/** Share a page to World: the post goes to the account service as the signed-in reader (POST /v1/me/posts; an app
 *  with an API of its own passes it on through kitapi). The answer says what happened in a word the panel can show. */
export async function shareToWorld(url: string, name: string, image: string): Promise<Posted> {
  const s = await readStation();
  if (!s) return { ok: false, why: "no-station" };
  const post = postFor(url, name, image, s.id);
  try {
    const r = await io(`${app().apiBase}/v1/me/posts`, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(post), quiet: true });
    if (r.status === 401) return { ok: false, why: "sign-in" };
    if (r.status === 404 || r.status === 405) return { ok: false, why: "no-route" };
    if (!r.ok) return { ok: false, why: "refused" };
    const got = cleanPost(await r.json().catch(() => null));
    return got ? { ok: true, post: got } : { ok: false, why: "refused" };
  } catch { return { ok: false, why: "offline" }; }
}

/** The words for each outcome, for a panel or a toast. */
export function postedSays(p: Posted): string {
  if (p.ok) return "Shared to World";
  return { "sign-in": "Sign in first to share to World.", "no-station": "This app is not on World yet.", "no-route": "This app cannot share to World yet.",
    refused: "World would not take it. Try again in a moment.", offline: "Offline: World is out of reach." }[p.why];
}
