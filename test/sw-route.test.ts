// Which way the service worker sends a request (src/sw/route.ts). The cases before the vignette rule are the worker's
// as it was (and before), so moving the decision into its own function changed nothing else.
import { describe, expect, test } from "bun:test";
import { routeOf, type RouteRules } from "../src/sw/route";

const ORIGIN = "https://app.example.test";
const BUILT = new Set([`${ORIGIN}/index.html`, `${ORIGIN}/assets/app-1a2b.js`, `${ORIGIN}/manifest.webmanifest`]);
const rules = (pass: RegExp, refresh?: (u: URL) => boolean): RouteRules => ({ origin: ORIGIN, pass, sharePath: "/share", built: (h) => BUILT.has(h), refresh });
const req = (path: string, o: Partial<{ method: string; mode: string; range: boolean }> = {}) =>
  ({ method: o.method ?? "GET", mode: o.mode ?? "navigate", range: o.range ?? false, url: new URL(path, ORIGIN) });

// an app's own lists: most send only /api to the network; tinykit sends four; this one would send /vignette too
const API = rules(/^\/api(\/|$)/);
const TINYKIT = rules(/^\/(api|data|extensions|docs)(\/|$)/);
const GREEDY = rules(/^\/(api|vignette)(\/|$)/);

describe("the vignette rule (v0.3.208)", () => {
  test("a vignette link opens from the cached shell", () => {
    expect(routeOf(req("/vignette/abc123"), API)).toBe("shell");
    expect(routeOf(req("/vignette/abc123?c=qr"), TINYKIT)).toBe("shell");
    expect(routeOf(req("/vignette"), API)).toBe("shell");
  });
  test("even for an app whose own list would send it to the network", () => {
    expect(routeOf(req("/vignette/abc123"), GREEDY)).toBe("shell");
    expect(routeOf(req("/api/v1/health"), GREEDY)).toBe(null);
  });
  test("only the /vignette/ folder: a page whose name starts the same is the app's own", () => {
    expect(routeOf(req("/vignettes"), GREEDY)).toBe("shell");      // not passed by GREEDY, so the shell as any page
    expect(routeOf(req("/vignettes", { mode: "cors" }), GREEDY)).toBe(null);
  });
  test("a vignette address fetched by a page (the lookup), not navigated to, is left to the network", () => {
    expect(routeOf(req("/vignette/abc123", { mode: "cors" }), API)).toBe(null);
  });
});

describe("everything else, as before", () => {
  test("/api navigations and fetches go to the network", () => {
    expect(routeOf(req("/api/v1/me"), API)).toBe(null);
    expect(routeOf(req("/api/v1/me", { mode: "cors" }), API)).toBe(null);
    expect(routeOf(req("/docs/readme.html"), TINYKIT)).toBe(null);
  });
  test("a page navigation gets the shell", () => {
    expect(routeOf(req("/"), API)).toBe("shell");
    expect(routeOf(req("/theme?x=1#top"), API)).toBe("shell");
  });
  test("a built file comes from the cache, navigated to or fetched", () => {
    expect(routeOf(req("/assets/app-1a2b.js", { mode: "no-cors" }), API)).toBe("file");
    expect(routeOf(req("/manifest.webmanifest"), API)).toBe("file");
    expect(routeOf(req("/index.html#x", { mode: "same-origin" }), API)).toBe("file");
  });
  test("the fleet's files are kept stale-while-revalidate", () => {
    expect(routeOf(req("/fleet.json", { mode: "cors" }), API)).toBe("fleet");
    expect(routeOf(req("/fleet/marks/a.png", { mode: "no-cors" }), API)).toBe("fleet");
  });
  test("the phone's Share menu POST is received; other POSTs and ranged reads are left alone", () => {
    expect(routeOf(req("/share", { method: "POST" }), API)).toBe("share");
    expect(routeOf(req("/vignette/abc123", { method: "POST" }), API)).toBe(null);
    expect(routeOf(req("/api/v1/x", { method: "POST" }), API)).toBe(null);
    expect(routeOf(req("/data/big.parquet", { mode: "cors", range: true }), API)).toBe(null);
  });
  test("another origin: only the app's named data files, nothing else", () => {
    const withData = rules(/^\/api(\/|$)/, (u) => u.host === "data.example.test");
    expect(routeOf(req("https://data.example.test/today.json", { mode: "cors" }), withData)).toBe("data");
    expect(routeOf(req("https://elsewhere.example.test/vignette/abc", { mode: "navigate" }), withData)).toBe(null);
    expect(routeOf(req("https://data.example.test/today.json", { mode: "cors" }), API)).toBe(null);
  });
});
