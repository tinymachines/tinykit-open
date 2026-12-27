// A vignette link, /vignette/<id> on the app's own domain: a page as it was shared, kept by the engine in kit-cdn. A
// person gets the app's own shell there, from NGINX, installed, from the service worker's cache (src/sw/route.ts);
// this file is what the shell does next. It asks the engine which page the link stands for, and that ask is the click
// (one an open: asked once a page load, and again only when the reader presses Try again after the engine did not
// answer). The page then opens in the state it was shared in, its query string and all, and the address bar keeps the
// /vignette/ address (the swap to the page's own address is for later).
//
// So that every page sees the shared page and not /vignette/<id>, the kit reads the address through here(): the
// page's path and query as the link means them, and location's own anywhere else. usePath and useSearch
// (lib/router.ts) follow it, and so does the kit's own code that reads state from the query. A page that reads
// location.pathname or location.search itself sees the vignette's address and opens at its default state instead;
// kit check holds every page to opening by a vignette link as at its own address (bin/vignette.ts).
//
// The link's channel tag is the one letter after the id (/vignette/<id>/q for a QR code; none for a plain link).
// While the engine is asked, a vignette address is not a page of the app, so the app's router draws the kit's
// NotHerePage, which shows the right thing for it: opening, ended, not this site's, or the engine away (Try again).
import { inSite } from "./insite";
import { useSyncExternalStore } from "react";
import { app } from "../app";
import { servicesOf } from "../services";
import { setStandsFor } from "./seo";

export const VIGNETTE_AT = /^\/vignette\/([a-z0-9]{6,16})(?:\/([a-z]))?\/?$/;

export type Look =
  | { state: "asking" }
  | { state: "open"; path: string; query: string; lang: string }
  | { state: "gone"; why: "off" | "ended" | "none" }
  | { state: "away" };

/** the vignette an address names, or null */
export function vignetteOf(pathname: string): { id: string; tag: string } | null {
  const m = pathname.match(VIGNETTE_AT);
  return m ? { id: m[1]!, tag: m[2] ?? "" } : null;
}

/** Where the engine is: the app's shortener when it names one, none when it shares by its own addresses
 *  (`shortener: false`), else kit-cdn. A lookup is a read, so a site not yet real asks too, and is told not found. */
export function engine(): string | null {
  const said = app().shortener;
  if (said === false || false) return null;   // a private app has no vignettes
  return typeof said === "string" ? said.replace(/\/$/, "") : servicesOf(app()).cdn;
}

const looks = new Map<string, Look>();
const subs = new Set<() => void>();
const told = () => { subs.forEach((f) => f()); window.dispatchEvent(new Event("tc:navigate")); };

/** What the engine said a page answer is, kept to the shapes it may take: a path on this site and a query. */
export function opened(body: unknown): Look | null {
  const b = body as { path?: unknown; query?: unknown; lang?: unknown } | null;
  if (!b || typeof b.path !== "string" || !/^\/(?!\/)[^?#\s]*$/.test(b.path) || !inSite(b.path) || VIGNETTE_AT.test(b.path)) return null;   // lib/insite
  const query = typeof b.query === "string" ? b.query.replace(/^\?/, "") : "";
  if (/[#\s]/.test(query)) return null;
  return { state: "open", path: b.path, query, lang: typeof b.lang === "string" ? b.lang : "" };
}

function ask(id: string, tag: string): void {
  const base = engine();
  let host = location.host;
  try { host = new URL(app().site).host; } catch { /* the address's own host */ }
  if (!base) { looks.set(id, { state: "gone", why: "none" }); return; }
  looks.set(id, { state: "asking" });
  const q = new URLSearchParams({ host, ...(tag ? { c: tag } : {}) });
  void fetch(`${base}/api/v1/vignettes/${id}?${q}`, { signal: AbortSignal.timeout(8000), credentials: "omit" })
    .then(async (r): Promise<Look> => {
      if (r.ok) return opened(await r.json().catch(() => null)) ?? { state: "gone", why: "none" };
      if (r.status === 410) {
        const d = (await r.json().catch(() => null) as { detail?: { state?: string } } | null)?.detail?.state;
        return { state: "gone", why: d === "ended" ? "ended" : "off" };
      }
      return r.status === 404 || r.status === 422 ? { state: "gone", why: "none" } : { state: "away" };
    })
    .catch((): Look => ({ state: "away" }))
    .then((l) => { looks.set(id, l); told(); });
}

/** The vignette at this address as the engine answered it; asks once, the first time. null when it is not one. */
export function lookAt(pathname: string = location.pathname): Look | null {
  const v = vignetteOf(pathname);
  if (!v) return null;
  if (!looks.has(v.id)) ask(v.id, v.tag);
  return looks.get(v.id)!;
}

/** Ask again, after the engine did not answer (the reader's Try again). */
export function askAgain(pathname: string = location.pathname): void {
  const v = vignetteOf(pathname);
  if (v && looks.get(v.id)?.state === "away") { ask(v.id, v.tag); told(); }
}

/** The address as the page means it: a vignette's page once the engine has said which, else location's own. */
export function here(): { pathname: string; search: string } {
  const l = lookAt(location.pathname);
  if (l?.state === "open") return { pathname: l.path, search: l.query ? `?${l.query}` : "" };
  return { pathname: location.pathname, search: l ? "" : location.search };
}

/** here() as a whole address on this origin */
export const hereHref = () => { const h = here(); return `${location.origin}${h.pathname}${h.search}`; };

/** The vignette at an address, followed: for the page that shows one being opened, ended or away. */
export function useLook(pathname: string): Look | null {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => lookAt(pathname), () => null);
}

// the head of a vignette link the engine has answered is its page's (lib/seo.ts describe)
setStandsFor((path) => { const l = vignetteOf(path) ? lookAt(path) : null; return l?.state === "open" ? { path: l.path, search: l.query } : null; });

/** for tests: forget every answer */
export function forgetLooks() { looks.clear(); }
