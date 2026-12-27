// A vignette link opened by the kit's router (lib/vignette.ts, the sharing engine's E1): the engine is asked once an
// open which page the link stands for, with the app's host and the link's channel tag; the page's path and query are
// what here() then reads, and so do withQuery, describe and the share panel's address; ended, never made, or the
// engine away are each told apart, and only away is asked again, on Try again. Chrome holds the rest: kit check opens
// every page by a vignette link (bin/vignette.ts).
import { afterEach, beforeEach, expect, test } from "bun:test";
import { defineApp } from "../src/app";
import { askAgain, engine, forgetLooks, here, hereHref, lookAt, opened, vignetteOf } from "../src/lib/vignette";
import { navigate, withQuery } from "../src/lib/router";
import { describe as head } from "../src/lib/seo";

const base = { name: "box", tagline: "a box", logo: "/logo.svg", build: { version: "0.0.0", commit: "x", date: "2026-01-01T00:00:00Z" }, doors: [], services: { cdn: "https://cdn.example.com" },
  pages: [{ path: "/", title: "Box", description: "The box." }, { path: "/zoo", title: "Widget zoo", description: "Every widget." }] };
const g = globalThis as unknown as { location?: { origin: string; host: string; pathname: string; search: string; href: string }; window?: unknown; history?: unknown; fetch: typeof fetch };
const realFetch = g.fetch;
let asked: string[] = [], told = 0, wrote: string[] = [];
let answer: () => Response | Promise<Response> = () => Response.json({ path: "/zoo", query: "kept=7&mark=<b>x</b>", lang: "es" });
const at = (path: string, search = "") => { g.location = { origin: "https://box.example.com", host: "box.example.com", pathname: path, search, href: `https://box.example.com${path}${search}` }; };
const settle = () => new Promise((r) => setTimeout(r, 5));

beforeEach(() => {
  forgetLooks();
  asked = []; told = 0; wrote = [];
  answer = () => Response.json({ path: "/zoo", query: "kept=7&mark=<b>x</b>", lang: "es" });
  defineApp({ ...base, site: "https://box.example.com" });
  g.window = { dispatchEvent: () => { told++; return true; }, scrollTo: () => {} };
  g.history = { state: null, pushState: (_: unknown, __: string, p: string) => wrote.push(`push ${p}`), replaceState: (_: unknown, __: string, p: string) => wrote.push(`replace ${p}`) };
  g.fetch = (async (url: string) => { asked.push(url); return answer(); }) as unknown as typeof fetch;
  at("/vignette/abcd2345/q");
});
afterEach(() => { g.fetch = realFetch; delete g.location; delete g.window; delete g.history; });

test("a vignette address is the id and the channel tag; anything else is not one", () => {
  expect(vignetteOf("/vignette/abcd2345")).toEqual({ id: "abcd2345", tag: "" });
  expect(vignetteOf("/vignette/abcd2345/q")).toEqual({ id: "abcd2345", tag: "q" });
  expect(vignetteOf("/vignette/abcd2345/")).toEqual({ id: "abcd2345", tag: "" });
  for (const p of ["/vignette", "/vignette/", "/vignettes/abcd2345", "/vignette/ABCD2345", "/vignette/ab", "/vignette/abcd2345/qq", "/x/vignette/abcd2345"]) expect(vignetteOf(p)).toBeNull();
});

test("the engine is asked once an open, with the app's own host and the link's tag; then here() is the page as shared", async () => {
  expect(here()).toEqual({ pathname: "/vignette/abcd2345/q", search: "" });   // asking: not a page yet
  expect(lookAt()?.state).toBe("asking");
  await settle();
  expect(asked).toEqual(["https://cdn.example.com/api/v1/vignettes/abcd2345?host=box.example.com&c=q"]);
  expect(told).toBe(1);                                                          // the router told, so usePath follows
  expect(here()).toEqual({ pathname: "/zoo", search: "?kept=7&mark=<b>x</b>" });
  expect(hereHref()).toBe("https://box.example.com/zoo?kept=7&mark=<b>x</b>");
  here(); lookAt(); here();
  await settle();
  expect(asked.length).toBe(1);                                                  // one click an open
  // a page's address elsewhere is location's own
  at("/theme", "?t=abc");
  expect(here()).toEqual({ pathname: "/theme", search: "?t=abc" });
  expect(asked.length).toBe(1);
});

test("the head, a page's next state and the share panel read the page the link stands for", async () => {
  lookAt(); await settle();
  expect(head("/vignette/abcd2345/q").name).toBe("Widget zoo");
  expect(head("/vignette/abcd2345/q").canonical).toBe("https://box.example.com/zoo");
  expect(withQuery({ kept: 8 })).toBe("/zoo?kept=8&mark=%3Cb%3Ex%3C%2Fb%3E");
  // a page writing back the state it opened with changes nothing: the bar keeps the link's address
  navigate("/zoo?kept=7&mark=<b>x</b>", { replace: true });
  expect(wrote).toEqual([]);
  navigate("/zoo?kept=8", { replace: true });
  expect(wrote).toEqual(["replace /zoo?kept=8"]);
});

test("ended, taken down, never made, another app's: gone, each said; the engine away: asked again only on Try again", async () => {
  answer = () => Response.json({ detail: { state: "ended" } }, { status: 410 });
  lookAt(); await settle();
  expect(lookAt()).toEqual({ state: "gone", why: "ended" });
  expect(here()).toEqual({ pathname: "/vignette/abcd2345/q", search: "" });
  askAgain(); await settle();
  expect(asked.length).toBe(1);
  for (const [r, why] of [[() => Response.json({ detail: { state: "off" } }, { status: 410 }), "off"], [() => new Response("{}", { status: 404 }), "none"], [() => Response.json({ path: "https://elsewhere.example/" }), "none"], [() => Response.json({ path: "/vignette/other999" }), "none"]] as const) {
    forgetLooks(); answer = r; lookAt(); await settle();
    expect(lookAt()).toEqual({ state: "gone", why });
  }
  forgetLooks(); asked = [];
  answer = () => { throw new Error("offline"); };
  lookAt(); await settle();
  expect(lookAt()).toEqual({ state: "away" });
  answer = () => new Response("", { status: 502 });
  askAgain(); await settle();
  expect(lookAt()).toEqual({ state: "away" });
  answer = () => Response.json({ path: "/", query: "" });
  askAgain(); await settle();
  expect(lookAt()).toEqual({ state: "open", path: "/", query: "", lang: "" });
  expect(asked.length).toBe(3);
});

test("what the engine says is held to a path on this site and a query; an app that shares by its own addresses asks nothing", async () => {
  expect(opened({ path: "/zoo", query: "?a=1" })).toEqual({ state: "open", path: "/zoo", query: "a=1", lang: "" });
  for (const b of [null, {}, { path: "zoo" }, { path: "//evil.example/x" }, { path: "/a b" }, { path: "/zoo", query: "a=1#x" }]) expect(opened(b)).toBeNull();
  expect(engine()).toBe("https://cdn.example.com");
  defineApp({ ...base, site: "https://box.example.com", shortener: "https://engine.test/" });
  expect(engine()).toBe("https://engine.test");
  defineApp({ ...base, site: "https://box.example.com", shortener: false });
  expect(engine()).toBeNull();
  expect(lookAt()).toEqual({ state: "gone", why: "none" });
  await settle();
  expect(asked).toEqual([]);
});
