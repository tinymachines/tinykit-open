// What QA-4 found in what a compiled page runs on (lib/pagerun.ts, lib/slots.ts, lib/pagehead.ts, lib/safemd.ts):
// an address that only looks as if it were in this site, a translated string filled twice, a brace of the words' own
// taken for a slot, a URL filled into prose shown with backslashes, a row that is not a row, and the head of a page
// whose path has a parameter.
import { describe, expect, test } from "bun:test";
import { defineApp } from "../src/app";
import { defineCopy } from "../src/lib/copy";
import { paramsOf, patternHead, withPageHeads } from "../src/lib/pagehead";
import * as R from "../src/lib/pagerun";
import { safeMarked } from "../src/lib/safemd";
import { describe as headFor, type PageInfo } from "../src/lib/seo";
import { fill, literal, slotsOf } from "../src/lib/slots";

const PAGES: PageInfo[] = [
  { path: "/", title: "Home", description: "The front.", index: true, card: "plain" },
  { path: "/things/new", title: "A new thing", description: "Make one.", index: false, card: "plain" },
  { path: "/things/:id", title: "Thing {id} of {{many}}", description: "What the thing {id} is.", index: true, card: "plain" },
];
defineApp(withPageHeads({ name: "qa4", tagline: "t", site: "https://qa4.example.invalid", logo: "/logo.svg", doors: [], pages: PAGES } as unknown as Parameters<typeof defineApp>[0] & { pages: PageInfo[] }) as Parameters<typeof defineApp>[0]);
const inSpanish = <T>(f: () => T): T => { const g = globalThis as { location?: { search: string } }, was = g.location; g.location = { search: "?hl=es" }; try { return f(); } finally { g.location = was; } };

describe("item 5: an address in this site", () => {
  test("one with a backslash is no address: a browser reads /\\host as //host", () => {
    for (const bad of ["/\\outside.example/x.png", "/\\\\outside.example/x", "\\/outside.example", "/a\\..\\b", "https://example.org\\@outside.example", "/ok\\"]) expect(R.address(bad)).toBeUndefined();
    for (const ok of ["/lang", "/a/b?q=1#c", "#here", "https://example.org/x"]) expect(R.address(ok)).toBe(ok);
    expect(R.link("/\\outside.example/x", "A link")).toBe("A link");
  });
  test("one with a control character is no address: a browser drops it, and /<tab>/host is //host (take-out 12e)", () => {
    for (const bad of ["/\t/outside.example", "/a\nb", "/\r/outside.example", "java\tscript:alert(1)", "/a\u0000b", "/x\u007f", "\u0001/x", "https://exa\nmple.org"]) expect(R.address(bad)).toBeUndefined();
  });
  test("the kit's safe Markdown holds its links and pictures to the same", () => {
    const html = (md: string) => safeMarked.parse(md, { async: false }) as string;
    expect(html("![one](/\\\\outside.example/one.png)")).not.toContain("<img");
    expect(html("![two](/\\outside.example/two.png)")).not.toContain("<img");
    expect(html("![three](/\t/outside.example/three.png)")).not.toContain("<img");
    expect(html("[a link](/\\outside.example/page)")).not.toContain("<a ");
    expect(html("[a link](/a\\b)")).not.toContain("<a ");
    expect(html("![here](/logo.svg) [in](/lang) [out](https://example.org/x)")).toBe(`<p><img src="/logo.svg" alt="here"> <a href="/lang">in</a> <a href="https://example.org/x" rel="noopener noreferrer">out</a></p>\n`);   // (a link to another site carries rel, so it is told nothing of this page)
  });
});

describe("items 6 and 7: a page's words and their slots", () => {
  test("a pattern is filled in one pass: a brace of its own is not a slot, and a value that reads like one is left alone", () => {
    expect(fill("Write {{0}} to show {0}", { 0: "Alder Creek" })).toBe("Write {0} to show Alder Creek");
    expect(fill("{0} then {1}", { 0: "{1}", 1: "SECOND" })).toBe("{1} then SECOND");
    expect(fill("{{{0}}}", { 0: "x" })).toBe("{x}");
    expect(fill("{a} {b} {{c}}", { a: 1 })).toBe("1 {b} {c}");
    expect(fill("{toString} {constructor}", {})).toBe("{toString} {constructor}");
    expect(literal("a {b} }c{")).toBe("a {{b}} }}c{{");
    expect(fill(literal("() => { return {0}; }"), { 0: "never" })).toBe("() => { return {0}; }");
    expect([slotsOf("{1} {0} {{2}} {0}"), slotsOf("no slots {{x}}")]).toEqual(["0,1", ""]);
  });
  test("in English, and in a language the app's copy has the key in: filled once, in the translation's own order (take-out 12d)", () => {
    defineCopy("es", { pg: { qa: { order: "{1} luego {0}", rows: "Mostrando **{0}** de 7.", braces: "Escribe {{0}} para ver {0}", kinds: "tipos", kind: "tipo" } } }, { name: "Español" });
    expect(R.words("pg.qa.order", "{0} then {1}", { 0: "FIRST", 1: "SECOND" })).toBe("FIRST then SECOND");
    inSpanish(() => {
      expect(R.words("pg.qa.order", "{0} then {1}", { 0: "FIRST", 1: "SECOND" })).toBe("SECOND luego FIRST");
      expect(R.words("pg.qa.order", "{0} then {1}", { 0: "{1}", 1: "SECOND" })).toBe("SECOND luego {1}");
      expect(R.words("pg.qa.braces", "Write {{0}} to show {0}", { 0: "Alder Creek" })).toBe("Escribe {0} para ver Alder Creek");
      // plural's words are the page's own and are said in the reader's language, as the compiled page passes them
      expect(R.words("pg.qa.rows", "Showing **{0}** of 7.", { 0: R.fmt.plural(2, R.words("pg.qa.kind", "kind"), R.words("pg.qa.kinds", "kinds")) })).toBe("Mostrando **2 tipos** de 7.");
      expect(R.words("pg.qa.absent", "No such key: {0}", { 0: "x" })).toBe("No such key: x");
    });
  });
});

describe("item 8: a value filled into prose", () => {
  test("a URL is shown whole, with no backslash, and Markdown makes no link of it", () => {
    const url = "https://example.org/data/a_b-c?x=1&y=*2*#frag";
    const safe = R.proseSafe(url);
    expect(safe).not.toContain("\\");
    const html = safeMarked.parse(`The source is ${safe}, as it is.`, { async: false }) as string;
    expect(html).not.toContain("<a ");
    expect(html).not.toContain("<em>");
    expect(html.replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n))).replace(/&amp;/g, "&")).toBe(`<p>The source is ${url}, as it is.</p>\n`);
  });
  test("and every other mark of Markdown is shown, not obeyed", () => {
    const html = (v: string) => safeMarked.parse(`Value: ${R.proseSafe(v)}`, { async: false }) as string;
    for (const v of ["**bold**", "[x](javascript:alert(1))", "<img src=x onerror=alert(1)>", "# heading", "1. list", "> quote", "`code`", "www.example.org", "a@example.org", "~~gone~~", "| a | b |"]) {
      const h = html(v);
      expect(h).toMatch(/^<p>Value: [^<]*<\/p>\n$/);   // one paragraph of text, with no element made of the value
    }
    expect(safeMarked.parse(`${R.proseSafe("    four spaces")} ${R.proseSafe("- item")}`, { async: false })).toMatch(/^<p>[^<]*<\/p>\n$/);
  });
});

describe("item 10: a list from data, for a widget that reads its rows' fields", () => {
  const PILL = { id: "text", label: "text", n: "number", title: "text?" } as const;
  test("what is not a row is left out; a row that lacks a field has it as nothing, not as a thing that throws", () => {
    const rows = R.records([null, "a word", 7, {}, { id: "ok", label: "A good row", n: 3 }, undefined, { id: "half", n: "x", title: null }, ["a list"]], PILL);
    expect(rows).toEqual([{ id: "", label: "", n: 0 }, { id: "ok", label: "A good row", n: 3 }, { id: "half", label: "", n: 0 }]);
    expect(() => rows.map((r) => (r.n as number).toLocaleString("en-US"))).not.toThrow();
    for (const none of [null, undefined, "words", 5, {}]) expect(R.records(none, PILL).length).toBeLessThanOrEqual(1);
    expect(R.records(null, PILL)).toEqual([]);
  });
  test("one record: the fields the widget reads, each of its kind; no record where there is none", () => {
    const SNAP = { date: "text", rows: "number?", bytes: "number?", url: "address?", unit: "pair?" } as const;
    expect(R.record({ date: "2026-12-01", rows: "34", unit: ["event", "events"], url: "/\\outside.example", extra: 1 }, SNAP)).toEqual({ date: "2026-12-01", rows: 34, unit: ["event", "events"] });
    expect(R.record({ date: 20261201, unit: ["one"] }, SNAP)).toEqual({ date: "20261201" });
    for (const none of [null, undefined, "words", 5, ["a"]]) expect(R.record(none, SNAP)).toBeUndefined();
    expect(R.record({ __proto__: { date: "inherited" } }, SNAP)).toEqual({ date: "" });
  });
});

describe("item 2: the head of a page whose path has a parameter", () => {
  // found by the example's own check on this branch: the helper is imported where the app is defined, before defineApp
  // has run, and it had pulled in lib/copy, whose language pref is made as it loads. Spanish and Japanese stopped working.
  test("lib/pagehead imports nothing that reads the app's config as it loads", async () => {
    const src = await Bun.file(new URL("../src/lib/pagehead.ts", import.meta.url)).text();
    expect([...src.matchAll(/^import .* from "([^"]+)";$/gm)].map((m) => m[1]).sort()).toEqual(["./seo", "./slots"]);
    const seo = await Bun.file(new URL("../src/lib/seo.ts", import.meta.url)).text(), slots = await Bun.file(new URL("../src/lib/slots.ts", import.meta.url)).text();
    expect([...seo.matchAll(/^import (?!type).* from "([^"]+)";$/gm)].map((m) => m[1])).toEqual(["../app"]);
    expect([...slots.matchAll(/^import /gm)].length).toBe(0);
  });
  test("a path's parameters, by the pattern", () => {
    expect(paramsOf("/things/:id", "/things/e7")).toEqual({ id: "e7" });
    expect(paramsOf("/a/:x/b/:y", "/a/1/b/two%20words")).toEqual({ x: "1", y: "two words" });
    for (const [pattern, path] of [["/things/:id", "/things"], ["/things/:id", "/things/"], ["/things/:id", "/things/a/b"], ["/things/:id", "/other/a"], ["/things/:id", "/things/%E0%A4%A"]] as const) expect(paramsOf(pattern, path)).toBeNull();
  });
  test("its title and description carry the value, its canonical is the address, and it may be indexed", () => {
    const h = patternHead(PAGES, "/things/e7")!;
    expect([h.title, h.name, h.description, h.canonical, h.index, h.status]).toEqual(["Thing e7 of {many} · qa4", "Thing e7 of {many}", "What the thing e7 is.", "https://qa4.example.invalid/things/e7", true, 200]);
    expect(patternHead(PAGES, "/things/a%7Bid%7D")!.name).toBe("Thing a{id} of {many}");   // a value that reads like a slot is not filled again
    expect(patternHead(PAGES, "/nothing/here")).toBeNull();
    expect(patternHead(PAGES, "/")).toBeNull();
  });
  test("through the kit's own describe: the page table first for a path it has, the pattern for one it describes, Not here for the rest", () => {
    expect(headFor("/things/e7").title).toBe("Thing e7 of {many} · qa4");
    expect([headFor("/things/e7").index, headFor("/things/e7").status]).toEqual([true, 200]);
    expect(headFor("/things/new").name).toBe("A new thing");
    expect(headFor("/").name).toBe("Home");
    expect([headFor("/nowhere").name, headFor("/nowhere").index, headFor("/nowhere").status]).toEqual(["Not here", false, 404]);
  });
  test("an app's own describe is still asked first", () => {
    const cfg = withPageHeads({ pages: PAGES, describe: (p: string) => (p === "/things/special" ? { title: "Special", name: "Special", description: "", canonical: "", index: false, card: "plain" as const, image: "", status: 200 as const } : null) });
    expect(cfg.describe!("/things/special", new URLSearchParams())!.name).toBe("Special");
    expect(cfg.describe!("/things/e7", new URLSearchParams())!.name).toBe("Thing e7 of {many}");
    expect(cfg.describe!("/zoo", new URLSearchParams())).toBeNull();
  });
  test("in the reader's language where the app's copy has the page's own key", () => {
    defineCopy("es", { app: { pages: { "/things/:id": { title: "Cosa {id} de {{muchas}}" } } } }, { name: "Español" });
    expect(inSpanish(() => patternHead(PAGES, "/things/e7")!.name)).toBe("Cosa e7 de {muchas}");
    expect(inSpanish(() => patternHead(PAGES, "/things/e7")!.description)).toBe("What the thing e7 is.");
  });
});
