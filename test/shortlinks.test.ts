// lib/share short links: which apps ask for them, and which address a short link stands for. A share is one vignette
// first: only the address and the language are sent, and every channel's link is that one vignette's on the app's own
// domain; a refusal falls back to the short links. One tap copies (copyShare): the copy holds the vignette's link
// once made, else a short link, else the page's own address, never an id made up first; and the panel can see what
// was asked without asking (askedLinks).
import { afterEach, beforeEach, expect, test } from "bun:test";
import { defineApp } from "../src/app";
import { askedLinks, CHANNELS, cardOf, channelOf, copyShare, sharedAddress, shortener, shortLinks, vignetteAnswer } from "../src/lib/share";

const base = { name: "box", tagline: "a box", logo: "/logo.svg", build: { version: "0.0.0", commit: "x", date: "2026-01-01T00:00:00Z" }, pages: [], doors: [], services: { cdn: "https://cdn.example.com" } };
const g = globalThis as unknown as { location?: unknown; fetch: typeof fetch };
const realFetch = g.fetch;
beforeEach(() => { g.location = { origin: "http://localhost:4440", href: "http://localhost:4440/zoo" }; });
afterEach(() => { g.fetch = realFetch; delete g.location; });

test("an app on a real site shares through the kit's CDN; one with no site yet, or that says no, by its own addresses", () => {
  defineApp({ ...base, site: "https://box.example.com" });
  expect(shortener()).toBe("https://cdn.example.com");
  for (const site of ["https://example.invalid", "https://box.test", "https://www.example", "http://localhost:4440"]) { defineApp({ ...base, site }); expect(shortener()).toBeNull(); }
  defineApp({ ...base, site: "https://box.example.com", shortener: false });
  expect(shortener()).toBeNull();
  defineApp({ ...base, site: "https://example.invalid", shortener: "/__short/" });
  expect(shortener()).toBe("/__short");
});

test("the short link stands for the page on the app's own site, wherever this copy runs", () => {
  defineApp({ ...base, site: "https://box.example.com" });
  expect(sharedAddress("http://localhost:4440/zoo?x=1#top")).toBe("https://box.example.com/zoo?x=1");
  expect(sharedAddress("/theme")).toBe("https://box.example.com/theme");
  expect(sharedAddress("https://box.example.com/")).toBe("https://box.example.com/");
  expect(sharedAddress("https://elsewhere.example/zoo")).toBeNull();
});

const TAG: Record<string, string> = { link: "", copy: "/c", qr: "/q", native: "/n", messages: "/m", email: "/e", social: "/s" };
const vignette = (id = "abcd2345", origin = "https://box.example.com") => ({ id, link: `${origin}/vignette/${id}`,
  links: Object.fromEntries(CHANNELS.map((c) => [c, `${origin}/vignette/${id}${TAG[c]}`])), title: "Zoo", blurb: "b", app: "box", picture: `https://cdn.example.com/vignettes/${id}/card.png` });
const short = () => ({ links: Object.fromEntries(CHANNELS.map((c) => [c, `https://cdn.example.com/s/${c}`])), title: "Zoo", blurb: "b", app: "box", picture: "https://cdn.example.com/s/link.png" });

test("a share is one vignette: only the address and the language go, and each channel's link is its own tag on the app's domain", async () => {
  defineApp({ ...base, site: "https://box.example.com" });
  const asked: { url: string; body: unknown }[] = [];
  g.fetch = (async (url: string, init: RequestInit) => { asked.push({ url, body: JSON.parse(String(init.body)) }); return Response.json(vignette(), { status: 201 }); }) as unknown as typeof fetch;
  const a = await shortLinks("http://localhost:4440/zoo?n=7#top", "es"), b = await shortLinks("/zoo?n=7", "es");
  expect(asked).toEqual([{ url: "https://cdn.example.com/api/v1/vignettes", body: { url: "https://box.example.com/zoo?n=7", lang: "es" } }]);
  expect(b).toBe(a);
  expect(a?.vignette).toBe("abcd2345");
  expect(a?.links.copy).toBe("https://box.example.com/vignette/abcd2345/c");
  expect(a?.links.qr).toBe("https://box.example.com/vignette/abcd2345/q");
  expect(a?.links.link).toBe("https://box.example.com/vignette/abcd2345");
  expect(a?.picture).toBe("https://cdn.example.com/vignettes/abcd2345/card.png");
  await shortLinks("/zoo?n=7", "en");
  expect(asked.length).toBe(2);
});

test("a vignette answer must be one vignette's links on this app's own site", () => {
  const mine = ["https://box.example.com", "http://localhost:4440"];
  expect(vignetteAnswer(vignette(), mine)?.vignette).toBe("abcd2345");
  expect(vignetteAnswer(vignette("abcd2345", "http://localhost:4440"), mine)?.links.email).toBe("http://localhost:4440/vignette/abcd2345/e");
  expect(vignetteAnswer(vignette("abcd2345", "https://elsewhere.example"), mine)).toBeNull();
  const two = vignette(); two.links.qr = "https://box.example.com/vignette/zzzz9999/q";
  expect(vignetteAnswer(two, mine)).toBeNull();
  const odd = vignette(); odd.links.copy = "javascript:alert(1)";
  expect(vignetteAnswer(odd, mine)).toBeNull();
  const less = vignette(); delete (less.links as Record<string, string>).social;
  expect(vignetteAnswer(less, mine)).toBeNull();
  expect(vignetteAnswer({ ...vignette(), id: "../x" }, mine)).toBeNull();
  expect(vignetteAnswer(null, mine)).toBeNull();
});

test("a refusal of the vignette falls back to short links, a miss is asked again, and nothing is thrown", async () => {
  defineApp({ ...base, site: "https://box.example.com" });
  const asked: { url: string; body: { url: string; lang: string; channels?: string[] } }[] = [];
  let vig: () => Response = () => new Response("too many", { status: 429 });
  let answer: () => Response = () => Response.json(short());
  g.fetch = (async (url: string, init: RequestInit) => { asked.push({ url, body: JSON.parse(String(init.body)) }); return url.endsWith("/vignettes") ? vig() : answer(); }) as unknown as typeof fetch;
  const a = await shortLinks("http://localhost:4440/zoo", "es");
  expect(asked.map((x) => x.url)).toEqual(["https://cdn.example.com/api/v1/vignettes", "https://cdn.example.com/api/v1/share"]);
  expect(asked[1]!.body).toEqual({ url: "https://box.example.com/zoo", lang: "es", channels: [...CHANNELS] });
  expect(a?.links.qr).toBe("https://cdn.example.com/s/qr");
  expect(a?.vignette).toBeUndefined();
  // a vignette answer of the wrong shape is a refusal too
  vig = () => Response.json({ ...vignette(), links: { copy: "https://elsewhere.example/vignette/abcd2345/c" } }, { status: 201 });
  expect((await shortLinks("/b", "en"))?.links.copy).toBe("https://cdn.example.com/s/copy");
  // both refused, a broken answer and a network that throws are all "none", and are asked again next time
  answer = () => new Response("no", { status: 422 });
  expect(await shortLinks("/a", "en")).toBeNull();
  answer = () => Response.json({ links: { copy: "javascript:alert(1)" } });
  expect(await shortLinks("/a", "en")).toBeNull();
  g.fetch = (async () => { throw new Error("offline"); }) as unknown as typeof fetch;
  expect(await shortLinks("/a", "en")).toBeNull();
  expect(asked.length).toBe(8);
  defineApp({ ...base, site: "https://example.invalid" });
  expect(await shortLinks("/zoo", "en")).toBeNull();
});

test("a place in the panel is one of the channels", () => {
  expect([channelOf("sms"), channelOf("email"), channelOf("x"), channelOf("mastodon")]).toEqual(["messages", "email", "social", "social"]);
});

test("what was asked is seen without asking, and the panel's first picture is the page's card drawn for its address", async () => {
  defineApp({ ...base, site: "https://box.example.com" });
  let n = 0;
  g.fetch = (async () => { n++; return Response.json(vignette("seen2345"), { status: 201 }); }) as unknown as typeof fetch;
  expect(askedLinks("/seen", "en")).toBeNull();
  expect(n).toBe(0);
  const p = shortLinks("/seen", "en");
  expect(askedLinks("http://localhost:4440/seen#x", "en")).toBe(p);
  expect(askedLinks("/seen", "ja")).toBeNull();
  await p;
  expect(n).toBe(1);
  expect(cardOf("http://localhost:4440/zoo?n=7")).toBe("https://cdn.example.com/api/v1/card?url=https%3A%2F%2Fbox.example.com%2Fzoo%3Fn%3D7");
  expect(cardOf("https://elsewhere.example/zoo")).toBeNull();
  defineApp({ ...base, site: "https://example.invalid" });
  expect([cardOf("/zoo"), askedLinks("/seen", "en")]).toEqual([null, null]);
});

test("one tap copies: the vignette's Copy link, written in the tap; with no engine and no short links, the page's own address", async () => {
  defineApp({ ...base, site: "https://box.example.com" });
  const w = globalThis as unknown as { ClipboardItem?: unknown; navigator: { clipboard?: unknown } };
  const realItem = w.ClipboardItem, realClip = w.navigator.clipboard;
  let board = "", writes = 0;
  w.ClipboardItem = class { constructor(public data: Record<string, Promise<Blob>>) {} };
  Object.defineProperty(w.navigator, "clipboard", { configurable: true, value: {
    write: (items: { data: Record<string, Promise<Blob>> }[]) => { writes++; return items[0]!.data["text/plain"]!.then(async (b) => { board = await b.text(); }); },
    writeText: () => Promise.reject(new Error("not used")) } });
  try {
    const sent: unknown[] = [];
    g.fetch = (async (_u: string, init: RequestInit) => { sent.push(JSON.parse(String(init.body))); await new Promise((ok) => setTimeout(ok, 20)); return Response.json(vignette("tap23456"), { status: 201 }); }) as unknown as typeof fetch;
    const p = copyShare("http://localhost:4440/zoo/buttons?x=1");
    expect(writes).toBe(1);   // begun in the tap, before the engine has answered
    expect(await p).toEqual({ ok: true, text: "https://box.example.com/vignette/tap23456/c", how: "tap" });
    expect(board).toBe("https://box.example.com/vignette/tap23456/c");
    expect(sent).toEqual([{ url: "https://box.example.com/zoo/buttons?x=1", lang: "en" }]);
    // the engine and the short links both refuse: the page's own address, a link that works
    g.fetch = (async () => new Response("no", { status: 503 })) as unknown as typeof fetch;
    expect(await copyShare("http://localhost:4440/down")).toEqual({ ok: true, text: "http://localhost:4440/down", how: "tap" });
  } finally {
    w.ClipboardItem = realItem;
    Object.defineProperty(w.navigator, "clipboard", { configurable: true, value: realClip });
  }
});
