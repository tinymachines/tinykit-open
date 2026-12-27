// Each page's data and its default state, in two tiers: the declarations in the page table (lib/seo.ts PageInfo:
// reads, state, writeup) and how kit check holds them to what a page asks for (bin/pagedata.ts). The Chrome pass
// itself runs in the example's kit check (example/app.yaml data: strict).
import { describe, expect, test } from "bun:test";
import { declProblems, frameRead, judge, normalRead, readKey, standard, writeups } from "../bin/pagedata";
import { seoJson } from "../src/lib/seo";
import { defineApp } from "../src/app";

describe("what counts as the page's data", () => {
  test("the kit's frame is not: sign-in, the account, the app pad, the manifest, the worker, built files", () => {
    for (const p of ["/api/v1/auth", "/api/v1/auth/mesh", "/api/v1/me", "/api/v1/me/prefs", "/api/v1/push/keys", "/fleet.json", "/fleet/tinykit.svg", "/manifest.webmanifest", "/sw.js", "/assets/kernel-Cq.wasm"])
      expect(frameRead(p)).toBe(true);
  });
  test("the app's own files and routes are", () => {
    for (const p of ["/data/apps.json", "/api/v1/checker", "/api/v1/about", "/api/openapi.json", "/api/v1/health", "/api/v1/meters", "/docs/x.json"])
      expect(frameRead(p)).toBe(false);
  });
  test("a read is written with its method when it is not a GET, and its query in key order", () => {
    expect(readKey("GET", "/api/v1/x", "?b=2&a=1")).toBe("/api/v1/x?a=1&b=2");
    expect(readKey("post", "/api/v1/x", "")).toBe("POST /api/v1/x");
    expect(normalRead("/api/v1/x?b=2&a=1")).toBe("/api/v1/x?a=1&b=2");
    expect(normalRead("POST /api/v1/x")).toBe("POST /api/v1/x");
  });
});

describe("the declarations", () => {
  test("good ones have nothing wrong", () => {
    expect(declProblems([
      { path: "/" }, { path: "/zoo", reads: ["/data/activity.json", "/api/v1/health"] },
      { path: "/calc", reads: ["/api/v1/calculate?n=7"], state: "?n=7" }, { path: "/x/qed", writeup: "/api/v1/exhibits/qed/writeup.md" },
    ])).toEqual([]);
  });
  test("an address off the app's host, the kit's frame, a state that is not a query, a writeup with reads", () => {
    expect(declProblems([
      { path: "/a", reads: ["https://elsewhere.example/x.json"] },
      { path: "/b", reads: ["/api/v1/me"] },
      { path: "/c", reads: "/data/x.json" },
      { path: "/d", state: "n=7" },
      { path: "/e", writeup: "/w.md", reads: ["/data/x.json"] },
      { path: "/f", reads: ["/x?b=1&a=2", "/x?a=2&b=1"] },
    ])).toEqual([
      `/a: the read "https://elsewhere.example/x.json" is not an address on the app's own host ("/data/x.json", "/api/v1/x?n=1", "POST /api/v1/x")`,
      `/b: "/api/v1/me" is the kit's frame, not the page's data: leave it out`,
      "/c: reads is a list of addresses",
      `/d: state is the query the page opens with ("?n=7"), not "n=7"`,
      "/e: a page with a writeup is an exhibit, whose agent page is the writeup: it declares no reads and no state",
      "/f: a read is listed twice",
    ]);
  });
  test("two tiers: standard pages are opened, exhibits are read by their writeup; an address with a pattern is not opened", () => {
    const pages = [{ path: "/" }, { path: "/x/qed", writeup: "/w.md" }, { path: "/t/:id" }, { path: "/zoo", reads: ["/d.json"] }];
    expect(standard(pages).map((p) => p.path)).toEqual(["/", "/zoo"]);
    expect(writeups(pages).map((p) => p.path)).toEqual(["/x/qed"]);
  });
});

describe("the declarations held to what the page asked for", () => {
  test("a page that fetches without declaring it fails, by the read", () => {
    expect(judge([], ["/data/activity.json"])).toEqual({ undeclared: ["/data/activity.json"], unasked: [] });
  });
  test("a read declared and never asked for fails too", () => {
    expect(judge(["/data/activity.json", "/api/v1/health"], ["/data/activity.json"])).toEqual({ undeclared: [], unasked: ["/api/v1/health"] });
  });
  test("the same reads in another order, or their query in another order, pass", () => {
    expect(judge(["/api/v1/x?b=2&a=1", "/d.json"], ["/d.json", readKey("GET", "/api/v1/x", "?a=1&b=2")])).toEqual({ undeclared: [], unasked: [] });
  });
  test("a post is its own read", () => {
    expect(judge(["/api/v1/x"], [readKey("POST", "/api/v1/x")])).toEqual({ undeclared: ["POST /api/v1/x"], unasked: ["/api/v1/x"] });
  });
});

describe("the engine reads the declarations from /seo.json", () => {
  test("the page table goes out with each page's reads, state and writeup, and what every page reads", () => {
    defineApp({ name: "t", tagline: "t", site: "https://t.invalid", prefix: "t", reads: ["/api/v1/tick"], pages: [
      { path: "/", title: "t", description: "d", index: true, card: "home", reads: ["/data/a.json"] },
      { path: "/x/q", title: "q", description: "d", index: true, card: "plain", writeup: "/api/v1/exhibits/q/writeup.md" },
    ] } as Parameters<typeof defineApp>[0]);
    const s = seoJson() as { reads?: string[]; pages: { path: string; reads?: string[]; writeup?: string }[] };
    expect(s.reads).toEqual(["/api/v1/tick"]);
    expect(s.pages[0]!.reads).toEqual(["/data/a.json"]);
    expect(s.pages[1]!.writeup).toBe("/api/v1/exhibits/q/writeup.md");
  });
});
