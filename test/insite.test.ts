// lib/insite (K1d; QA-4 of the app language): an address a browser reads as another site's is not an address of this
// site, in each place that asks. Three such addresses, as QA wrote them: "/\host" and "/\\host" (a browser reads a
// backslash as a slash, so both are "//host"), and "/<tab>/host" (a browser drops the tab, so it is too).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanMark, cleanPicture, cleanRoom } from "../src/lib/card";
import { fairAddress, inSite, linkTo, oddAddress, windowOf } from "../src/lib/insite";
import { safeMarked } from "../src/lib/safemd";
import { opened } from "../src/lib/vignette";

const ELSEWHERE = ["/\\host/x", "/\\\\host/x", "/\t/host/x"];
const HERE = ["/", "/lang", "/a/b?q=1#c", "/slot/e7"];
const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");

test("the three addresses are what a browser makes of them: another site's", () => {
  // WHATWG URL, as a browser's address bar and its links have it
  for (const a of ELSEWHERE) expect(new URL(a, "https://this.example/page").host).toBe("host");
  for (const a of HERE) expect(new URL(a, "https://this.example/page").host).toBe("this.example");
});

describe("one helper", () => {
  test("inSite, oddAddress, fairAddress", () => {
    for (const a of ELSEWHERE) expect([inSite(a), oddAddress(a), fairAddress(a)]).toEqual([false, true, undefined]);
    for (const a of HERE) expect([inSite(a), oddAddress(a), fairAddress(a)]).toEqual([true, false, a]);
    for (const a of ["//host/x", "https://host/x", "x", "", "#here"]) expect(inSite(a)).toBe(false);
    for (const a of ["/a\\b", "/a\nb", "/a\rb", "/a\u0000b", "/a\u007fb", "https://host\\@other/"]) expect(oddAddress(a)).toBe(true);
    expect([fairAddress("https://host/x"), fairAddress("mailto:a@b.example"), fairAddress(""), fairAddress(null), fairAddress(undefined)]).toEqual(["https://host/x", "mailto:a@b.example", undefined, undefined, undefined]);
  });
  test("the kit's safe Markdown, which keeps the rule in its own lines, agrees with it", () => {
    const html = (md: string) => safeMarked.parse(md, { async: false }) as string;
    for (const a of ELSEWHERE) { const esc = a.replace(/\\/g, "\\\\"); expect(html(`![pic](${esc})`)).not.toContain("<img"); expect(html(`[words](${esc})`)).not.toContain("<a "); }
    expect(html("![here](/logo.svg) [in](/lang) [out](https://example.org/x)")).toBe(`<p><img src="/logo.svg" alt="here"> <a href="/lang">in</a> <a href="https://example.org/x" rel="noopener noreferrer">out</a></p>\n`);   // (a link to another site carries rel, so it is told nothing of this page)
    expect(src("lib/safemd.ts")).toContain('const here = (h: string) => !odd(h) && h.startsWith("/") && !h.startsWith("//");');
  });
});

describe("each place that asks", () => {
  test("components/GeoMap: a point's link", () => {
    for (const a of ELSEWHERE) expect(fairAddress(a)).toBeUndefined();   // the box draws no link
    const s = src("components/GeoMap.tsx");
    expect(s).toContain("const link = fairAddress(p?.href);");
    expect(s).toContain("const go = (href: string) => (inSite(href) ? navigate(href) : (location.href = href));");
    // (the link is marked where it leaves the site, with rel and its host; until then this line held the anchor with its
    // href and its press alone)
    expect(s).toContain("{link ? <a href={link} rel={relFor(link)} data-outside={outsideHost(link) ?? undefined} onClick={(e) => { e.preventDefault(); go(link); }}>");
    expect(s).not.toContain("href={p.href}");
  });
  test("components/Markdown: a link in the app's own Markdown", () => {
    for (const a of ELSEWHERE) expect(linkTo(a)).toBeNull();
    for (const a of HERE) expect(linkTo(a)).toEqual({ page: a });
    expect(linkTo("https://example.org/x")).toEqual({ url: "https://example.org/x" });
    // the page's own say is asked, and held to the same
    expect(linkTo("notes/one.md", (h) => ({ page: `/notebook?entry=${h}` }))).toEqual({ page: "/notebook?entry=notes/one.md" });
    for (const a of ELSEWHERE) { expect(linkTo("x", () => ({ page: a }))).toBeNull(); expect(linkTo("x", () => ({ url: a }))).toBeNull(); expect(linkTo(a, (h) => ({ url: h }))).toBeNull(); }
    const s = src("components/Markdown.tsx");
    expect(s).toContain("const to = linkTo(href, link);");
    expect(s).toContain('if (!to) { a.removeAttribute("href"); continue; }');
    expect(s).not.toContain('!href.startsWith("//")');
  });
  test("components/PageWindow: the page it frames", () => {
    for (const a of ELSEWHERE) expect(windowOf(a)).toBe("none");
    for (const a of HERE) expect(windowOf(a)).toBe("own");
    expect([windowOf("https://example.org/"), windowOf("")]).toEqual(["other", "none"]);
    const s = src("components/PageWindow.tsx");
    expect(s).toContain('const what = windowOf(src), own = what === "own";');
    expect(s).toContain('src={load && what !== "none" ? url : undefined}');
    expect(s).not.toContain('!src.startsWith("//")');
  });
  test("lib/card: a card's paths (a room's page and picture, a picture's source, a mark)", () => {
    expect(cleanRoom({ path: "/zoo", title: "The zoo", picture: "/zoo.png" })).toEqual({ path: "/zoo", title: "The zoo", picture: "/zoo.png" });
    expect(cleanPicture({ src: "/cover.png", w: 10, h: 10 })).toEqual({ src: "/cover.png", w: 10, h: 10 });
    expect(cleanMark({ ground: "#ffffff", brand: "#112658", light: "/logo.svg", dark: "/logo-dark.svg" })).toEqual({ light: "/logo.svg", dark: "/logo-dark.svg", ground: "#ffffff", brand: "#112658" });
    for (const a of ELSEWHERE) {
      expect(cleanRoom({ path: a, title: "The zoo" })).toBeNull();
      expect(cleanRoom({ path: "/zoo", title: "The zoo", picture: a })).toEqual({ path: "/zoo", title: "The zoo" });
      expect(cleanPicture({ src: a, w: 10, h: 10 })).toBeUndefined();
      expect(cleanMark({ ground: "#ffffff", brand: "#112658", light: a, dark: a })).toBeNull();
      expect(cleanMark({ ground: "#ffffff", brand: "#112658", light: a, dark: "/logo-dark.svg" })).toEqual({ light: null, dark: "/logo-dark.svg", ground: "#ffffff", brand: "#112658" });
    }
  });
  test("lib/vignette: the page an answer opens", () => {
    for (const a of ELSEWHERE) expect(opened({ path: a, query: "" })).toBeNull();
    expect(opened({ path: "/lang", query: "?q=1" })).toEqual({ state: "open", path: "/lang", query: "q=1", lang: "" });
  });
});
