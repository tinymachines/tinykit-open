// The fleet: every app on the kit with a site, as `kit check` and `kit deploy` write it into the build
// (dist/fleet.json and dist/fleet/<id>.svg, from tinykit's atlas), for the header's app pad (components/AppPad), the
// full-screen one and the roller's Macros face.
//
// The list is live. The build's copy is a deploy old, so an app added to the registry was missing from every app
// built before it. The registry says where its live list is (tinykit's data/apps.json `live`, which `kit fleet`
// copies into the build's fleet.json): the kit's CDN, where tinykit puts the list each time a manifest changes. A
// page draws the build's copy at once, then asks the live list (round any kept copy, so a new app shows at the next
// load) and draws that: its apps, names and order. An app in both keeps this build's mark, served from this site and
// kept offline; one the build does not have takes the live list's, read beside it on the CDN. Offline, or a live list
// that does not come or does not read, the build's copy stands. A list with no `live` (a check's stand-in) is all
// there is.
import { useEffect, useState, useSyncExternalStore } from "react";
import { app } from "../app";
import { servicesOf } from "../services";

export interface FleetApp {
  id: string; name: string; site: string;
  /** this build's copy of the app's mark, and its dark-ground one */
  logo: string | null; logoDark: string | null;
  /** the ground of the theme the app opens in, and whether that is dark: the mark sits on it */
  ground: string | null; brand: string | null; dark: boolean;
}
/** `live`: where the registry's list is now, as the registry said when this was built (an http(s) address) */
export interface Fleet { generated: string; apps: FleetApp[]; live?: string }

const str = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const orNull = (v: unknown) => (str(v) ? v : null);

/** A list as it came over the wire, made safe: its apps with an id, a name and an http(s) site, each mark an address
 *  read against `base` (the list's own; one on `here`, the page's origin, stays a path as the build wrote it), and
 *  `live` only when it is an http(s) address. null when no app is left. */
export function takeFleet(j: unknown, base: string, here = typeof location === "undefined" ? "" : location.origin): Fleet | null {
  if (!j || typeof j !== "object") return null;
  const o = j as { generated?: unknown; apps?: unknown; live?: unknown };
  if (!Array.isArray(o.apps)) return null;
  const at = (u: unknown) => { if (!str(u)) return null; try { const x = new URL(u, base); return x.origin === here ? x.pathname + x.search : x.href; } catch { return null; } };
  const web = (u: unknown) => { if (!str(u)) return null; try { const x = new URL(u); return x.protocol === "https:" || x.protocol === "http:" ? x.href : null; } catch { return null; } };
  const apps: FleetApp[] = [];
  for (const a of o.apps as Record<string, unknown>[]) {
    if (!a || typeof a !== "object" || !str(a.id) || !str(a.name) || !web(a.site) || apps.some((x) => x.id === a.id)) continue;
    apps.push({ id: a.id, name: a.name, site: a.site as string, logo: at(a.logo), logoDark: at(a.logoDark), ground: orNull(a.ground), brand: orNull(a.brand), dark: a.dark === true });
  }
  if (!apps.length) return null;
  const live = web(o.live);
  return { generated: str(o.generated) ? o.generated : "", apps, ...(live ? { live } : {}) };
}

/** The registry's list laid over the build's: the live list's apps, names, sites and order; an app the build has keeps
 *  its own marks (this site's, kept offline). No live list: the build's. */
export function mergeFleet(built: Fleet | null, live: Fleet | null): Fleet | null {
  if (!live) return built;
  const mine = new Map((built?.apps ?? []).map((a) => [a.id, a]));
  const apps = live.apps.map((a) => { const b = mine.get(a.id); return b && (b.logo || b.logoDark) ? { ...a, logo: b.logo, logoDark: b.logoDark } : a; });
  return { generated: live.generated, apps, ...(built?.live ? { live: built.live } : {}) };
}

const own = (url: string, init?: RequestInit): Promise<Fleet | null> =>
  fetch(url, init).then((r) => (r.ok ? r.json() : null)).then((j) => takeFleet(j, new URL(url, location.href).href)).catch(() => null);

/** The registry's list, from where the build says it is: round any kept copy (`no-cache` asks the server whether it
 *  changed, which is cheap), no cookies, eight seconds at most. null on a miss. */
export function liveFleet(url: string): Promise<Fleet | null> {
  return own(url, { cache: "no-cache", credentials: "omit", mode: "cors", signal: AbortSignal.timeout(8000) });
}

/** no list named (src/services.js), so the build has no fleet.json: nothing is asked for */
const none = () => { let a; try { a = app(); } catch { /* read before defineApp: the kit's own word */ } return servicesOf(a).fleet === null; };
let read: Promise<Fleet | null> | null = null;
/** The build's own list (fleet.json), read once a page. */
export function readFleet(url = "/fleet.json"): Promise<Fleet | null> {
  read ??= none() ? Promise.resolve(null) : own(url);
  return read;
}

/** The fleet as the server has it now, past every kept copy: `cache: "reload"` goes round the browser's cache, and
 *  tells the service worker to ask the network first (sw/worker.ts fleet). null on a miss (offline, no fleet). */
export function freshFleet(url = "/fleet.json"): Promise<Fleet | null> {
  return none() ? Promise.resolve(null) : own(url, { cache: "reload" });
}

// -- the list a page draws: the build's at once, the live one once it comes; one for every pad on the page ------------
let now: Fleet | null | undefined;   // undefined: the build's copy is not read yet
let liveNow: Fleet | null = null;
const heard = new Set<() => void>();
const tell = (f: Fleet | null) => { if (JSON.stringify(f) === JSON.stringify(now)) return; now = f; heard.forEach((h) => h()); };
let begun = false;
function begin() {
  if (begun || typeof window === "undefined") return;
  begun = true;
  void readFleet().then((b) => {
    if (now === undefined || !liveNow) tell(mergeFleet(b, liveNow));
    if (b?.live) void liveFleet(b.live).then((l) => { if (l) { liveNow = l; tell(mergeFleet(b, l)); } });
  });
}
const listen = (f: () => void) => { begin(); heard.add(f); return () => { heard.delete(f); }; };

/** The list this page draws: undefined until the build's copy is read, null when there is none, then the live
 *  registry's once it answers (the roller's Macros face waits on undefined with empty plates). */
export function useFleetNow(): Fleet | null | undefined {
  return useSyncExternalStore(listen, () => now, () => undefined);
}

/** The fleet for a page that stays open: the kept copy at once, then
 *  the server's, asked again whenever the page comes back to the front, the network comes back, and every `every` ms
 * while the page is looked at; and the registry's live list beside it. The page is told only when the
 *  list differs. undefined while the first read is out; null when there is no fleet at all. A miss keeps what is
 *  shown. */
export function useLiveFleet(every = 5 * 60_000): Fleet | null | undefined {
  const [f, setF] = useState<Fleet | null | undefined>(undefined);
  useEffect(() => {
    let on = true, shown = "";
    const show = (x: Fleet | null, first = false) => {
      if (!on || (!x && !first)) return;
      const key = JSON.stringify(x);
      if (key === shown) return;
      shown = key;
      if (x) { read = Promise.resolve(x); tell(x); }   // the header's pad on this page reads the same list
      setF(x);
    };
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      void freshFleet().then(async (b) => {
        const l = b?.live ? await liveFleet(b.live) : null;
        show(mergeFleet(b, l));
      });
    };
    void readFleet().then((x) => { show(x, true); ask(); });
    const seen = () => ask();
    const back = (e: PageTransitionEvent) => { if (e.persisted) ask(); };
    document.addEventListener("visibilitychange", seen);
    addEventListener("online", seen);
    addEventListener("pageshow", back);
    const timer = setInterval(ask, every);
    return () => { on = false; clearInterval(timer); document.removeEventListener("visibilitychange", seen); removeEventListener("online", seen); removeEventListener("pageshow", back); };
  }, [every]);
  return f;
}

/** The list for the header's pad: null until there is one (the pad's button stays away), then as useFleetNow. */
export function useFleet(): Fleet | null {
  return useFleetNow() ?? null;
}

/** this app in the fleet: the one whose site is this page's origin */
export const isHere = (a: FleetApp) => { try { return new URL(a.site).origin === location.origin; } catch { return false; } };

/** The grid that puts `n` icons in one panel `w` wide and at most `h` tall with no scroll: the largest icon any number
 *  of columns allows, each icon `size` square (36 to `max` px, 72 in the header's pad) with a name `label` px under it,
 *  `gap` between, and `chrome` px of a cell's own padding and inner gap above and below (12 in the header's pad, 18 in
 * the full-screen one). The full-screen pad asks for up to 120. An icon is as large as
 *  both the width and the height let it be: where the rows would run past `h`, the icons shrink to fit before another
 *  column is taken (v0.3.193: the twenty-fifth app put the full-screen pad's seventh row off a phone's screen, since
 *  the height was reckoned with the header's 12 px of chrome and never shrank an icon). Of equal sizes, the fewest
 *  columns. With no size of 36 or more that fits, the last one tried, which scrolls. */
export function fitGrid(n: number, w: number, h: number, gap = 10, label = 20, max = 72, chrome = 12): { cols: number; size: number } {
  let best: { cols: number; size: number } | null = null, last = { cols: Math.max(1, Math.min(n, 4)), size: 36 };
  for (let cols = 1; cols <= Math.max(1, n); cols++) {
    const wide = Math.min(max, Math.floor((w - gap * (cols - 1)) / cols) - 12);
    if (wide < 36) break;
    const rows = Math.ceil(n / cols), tall = Math.floor((h - gap * (rows - 1)) / rows) - chrome - label;
    last = { cols, size: wide };
    const size = Math.min(wide, tall);
    if (size >= 36 && (!best || size > best.size)) best = { cols, size };
  }
  return best ?? last;
}
