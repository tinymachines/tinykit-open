// Which way the service worker sends a request (worker.ts), as one small function with no worker globals, so a test
// under bun can hold it (test/sw-route.test.ts). What each answer means:
//   share  a POST of the phone's Share menu to the share path: received here
//   shell  a page navigation: the cached shell (index.html)
//   file   a built file: from the cache, keyed by its revision
//   fleet  the fleet's file and its marks: stale-while-revalidate
//   data   an app's small data file it named (refresh): stale-while-revalidate
//   null   left to the network
// A vignette link always opens from the cached shell, whatever the app's own
// `pass` says: the shell then asks the engine which page the link stands for, and that lookup counts the click.

export type Route = "share" | "shell" | "file" | "fleet" | "data" | null;

export const VIGNETTE = /^\/vignette(\/|$)/;
export const isFleet = (p: string) => p === "/fleet.json" || p.startsWith("/fleet/");

export interface RouteRequest { method: string; mode: string; url: URL; range: boolean }
export interface RouteRules {
  /** the worker's own origin */
  origin: string;
  /** navigations the shell must never answer (the app's own: the API, pages served by something else) */
  pass: RegExp;
  /** the path the phone's Share menu posts to */
  sharePath: string;
  /** is this address (no hash) a built file the worker keeps */
  built: (href: string) => boolean;
  /** the app's small data files, when it names them */
  refresh?: (url: URL) => boolean;
}

export function routeOf(r: RouteRequest, at: RouteRules): Route {
  const { url } = r, here = url.origin === at.origin, href = url.href.split("#")[0]!;
  if (r.method === "POST" && here && url.pathname === at.sharePath) return "share";
  if (r.method !== "GET" || r.range) return null;
  if (here) {
    if (r.mode === "navigate" && (VIGNETTE.test(url.pathname) || (!at.pass.test(url.pathname) && !at.built(href)))) return "shell";
    if (at.built(href)) return "file";
    if (isFleet(url.pathname)) return "fleet";
    return null;
  }
  return at.refresh?.(url) ? "data" : null;
}
