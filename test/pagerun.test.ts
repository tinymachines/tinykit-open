// What a compiled page runs on (lib/pagerun.ts, the app language v0) and the held page (lib/heldpage.ts): values read
// without trust, the closed expressions and formatters, a link that goes only where a reader may be sent, state to and
// from the address, and the route for a path.
import { describe, expect, test } from "bun:test";
import { defineApp } from "../src/app";
import * as R from "../src/lib/pagerun";
import { heldPage } from "../src/lib/heldpage";
import type { StateDef } from "../src/types/page";

defineApp({ name: "pagerun", tagline: "t", site: "https://example.invalid", logo: "/logo.svg", doors: [] } as unknown as Parameters<typeof defineApp>[0]);

describe("values", () => {
  test("a path steps through own fields only, never what a value inherits", () => {
    const v = { a: { b: [{ c: 1 }, { c: 2 }] }, s: "words" };
    expect(R.get(v, ["a", "b", "1", "c"])).toBe(2);
    expect(R.get(v, ["a", "b", "c"])).toEqual([1, 2]);            // a step into a list by a name: that field of each
    expect(R.get(v, ["nope", "deeper"])).toBeUndefined();
    for (const k of ["__proto__", "constructor", "toString", "hasOwnProperty"]) expect(R.get(v, [k])).toBeUndefined();
    expect(R.get(v, ["s", "length"])).toBeUndefined();            // a string has no fields a page may read
    expect(R.get("words", ["constructor"])).toBeUndefined();
    expect(R.get(null, ["a"])).toBeUndefined();
  });
  test("a pointer (RFC 6901)", () => {
    const v = { "a/b": { "~x": [10, 20] }, k: 1 };
    expect(R.pointer(v, "")).toBe(v);
    expect(R.pointer(v, "/a~1b/~0x/1")).toBe(20);
    expect(R.pointer(v, "/k/deeper")).toBeUndefined();
    expect(R.pointer(v, "/__proto__")).toBeUndefined();
    expect(R.pointer([1], "/length")).toBeUndefined();
  });
  test("coercions never throw and never run anything", () => {
    expect([R.text(null), R.text(3), R.text(true), R.text(["a", 1]), R.text({ toString: () => "ran" }), R.text(() => "ran")]).toEqual(["", "3", "true", "a, 1", "", ""]);
    expect([R.num("4.5"), R.num("x", 7), R.num(null), R.num(""), R.num(Infinity, 2)]).toEqual([4.5, 7, 0, 0, 2]);
    expect([R.truthy([]), R.truthy(["a"]), R.truthy("0"), R.truthy("false"), R.truthy("no"), R.truthy(0)]).toEqual([false, true, false, false, true, false]);
    expect(R.oneOf("crimson", ["teal", "grey"] as const, "grey")).toBe("grey");
    expect(R.oneOf("teal", ["teal", "grey"] as const, "grey")).toBe("teal");
  });
  test("an address is one a reader may be sent to, or nothing", () => {
    for (const ok of ["/lang", "/lang?q=a#b", "#here", "https://example.org/x", "http://example.org", "mailto:a@example.org"]) expect(R.address(ok)).toBe(ok);
    for (const bad of ["javascript:alert(1)", " JaVaScRiPt:alert(1)", "java\nscript:alert(1)", "data:text/html,<script>1</script>", "vbscript:x", "//evil.example", "evil.example/x", "", null, {}, "\u0000/x"]) expect(R.address(bad)).toBeUndefined();
  });
});

describe("the closed expressions", () => {
  test("comparisons: numbers by size, words as words, nothing equal only to nothing", () => {
    expect([R.eq(1, "1"), R.eq("a", "a"), R.eq(null, undefined), R.eq(null, 0), R.eq([1, 2], [1, 2]), R.eq([], []), R.ne("a", "b")]).toEqual([true, true, true, false, true, true, true]);
    expect([R.lt(2, 10), R.lt("2", "10"), R.lt("b", "a"), R.ge(5, 5), R.gt(null, 1), R.le(null, null)]).toEqual([true, true, false, true, false, false]);
  });
  test("in, contains (case-blind), count and sum", () => {
    expect([R.isIn("b", ["a", "b"]), R.isIn("c", ["a", "b"]), R.isIn("a", null)]).toEqual([true, false, false]);
    expect([R.contains("Reno, Nevada", "RENO"), R.contains("Reno", ""), R.contains(["Quake", "Flood"], "flood"), R.contains(null, "x")]).toEqual([true, true, true, false]);
    expect([R.count([1, 2, 3]), R.count("abc"), R.count(null), R.sum([1, "2", null, "x"]), R.sum(null)]).toEqual([3, 3, 0, 3, 0]);
  });
  test("each: where, sort (nothing last, ties in their own order) and limit", () => {
    const rows = [{ id: "a", n: 2 }, { id: "b", n: null }, { id: "c", n: 10 }, { id: "d", n: 2 }];
    const ids = (q?: Parameters<typeof R.each>[1]) => R.each(rows, q).map((r) => (r as { id: string }).id).join("");
    expect(ids()).toBe("abcd");
    expect(ids({ sort: [[["n"], false]] })).toBe("adcb");
    expect(ids({ sort: [[["n"], true]] })).toBe("cadb");
    expect(ids({ sort: [[["n"], true], [["id"], true]], limit: 2 })).toBe("cd");
    expect(ids({ where: (r) => R.ge(R.get(r, ["n"]), 2), limit: 99 })).toBe("acd");
    expect(R.each(null)).toEqual([]);
    expect(R.keyOf({ id: "x" }, ["id"], 3)).toBe("x");
    expect(R.keyOf({}, ["id"], 3)).toBe("#3");
  });
});

describe("the closed formatters", () => {
  test("each of the nine that give words", () => {
    expect(R.fmt.date("2026-11-07T20:40:00Z")).toBe("Nov 7, 2026");
    expect(R.fmt.date("2026-11-07", "long")).toBe("November 7, 2026");
    expect(R.fmt.date("not a date")).toBe("not a date");
    expect(R.fmt.time("2026-11-07T20:40:00Z")).toBe("20:40");
    expect([R.fmt.number(1234567.891), R.fmt.number(3, 2), R.fmt.number("x")]).toEqual(["1,234,567.891", "3.00", "x"]);
    expect([R.fmt.round(5.25, 1), R.fmt.round(7), R.fmt.round("x", 1)]).toEqual(["5.3", "7", "x"]);
    expect([R.fmt.bytes(12), R.fmt.bytes(1536), R.fmt.bytes(2_500_000), R.fmt.bytes(150_000)]).toEqual(["12 B", "1.5 kB", "2.5 MB", "150 kB"]);
    expect([R.fmt.plural(1, "event", "events"), R.fmt.plural(3, "event", "events"), R.fmt.plural(1234, "row", "rows")]).toEqual(["1 event", "3 events", "1,234 rows"]);
    expect([R.fmt.cut("abcdefghij", 4), R.fmt.cut("abc", 4)]).toEqual(["abcd…", "abc"]);
    expect(R.fmt.upper("reviewed")).toBe("REVIEWED");
    expect([R.fmt.map("live", { live: "teal" }, "grey"), R.fmt.map("down", { live: "teal" }, "grey"), R.fmt.map("down", { live: "teal" }), R.fmt.map("toString", { live: "teal" }, "grey")]).toEqual(["teal", "grey", "down", "grey"]);
  });
  test("link: an anchor only for an address a reader may be sent to; the words alone for anything else", () => {
    const el = (n: unknown) => n as { type: string; props: { href: string; children: string; onClick?: unknown; rel?: string } };
    const inside = el(R.link("/lang/events?kind=quake", "Quakes"));
    expect([inside.type, inside.props.href, inside.props.children, typeof inside.props.onClick]).toEqual(["a", "/lang/events?kind=quake", "Quakes", "function"]);
    const outside = el(R.link("https://example.org/x", undefined));
    expect([outside.type, outside.props.href, outside.props.children, outside.props.rel]).toEqual(["a", "https://example.org/x", "https://example.org/x", "noopener"]);
    expect(R.link("javascript:alert(1)", "Run")).toBe("Run");
    expect(R.link("javascript:alert(1)", undefined)).toBe("javascript:alert(1)");
    expect(R.link(null, "x")).toBe("x");
  });
  test("a value filled into prose is shown, not obeyed", () => {
    // every mark as a character reference, which Markdown reads as the character and never as markup
    expect(R.proseSafe("**bold** <b>")).toBe("&#42;&#42;bold&#42;&#42; &#60;b&#62;");
    expect(R.proseSafe("two\nlines   and\ttabs")).toBe("two lines and tabs");
    expect(R.proseSafe("Reno, Nevada 5.3")).toBe("Reno&#44; Nevada 5&#46;3");
    expect(R.proseSafe("https://example.org/a_b")).not.toMatch(/[\\]|:\/\//);   // no backslash, and nothing Markdown would link
  });
  test("a page's words: the page file's English, its {0} values filled", () => {
    expect(R.words("pg.x.1", "M{0} near {1}", { 0: "5.3", 1: "Reno" })).toBe("M5.3 near Reno");
    expect(R.words("pg.x.2", "{braces} stay")).toBe("{braces} stay");
  });
});

describe("state and the address", () => {
  const D: Record<string, StateDef> = {
    q: { in: "address", param: "q", type: "text", default: "" },
    n: { in: "address", param: "n", type: "number", default: 1 },
    on: { in: "address", param: "on", type: "flag", default: false },
    tone: { in: "address", param: "tone", type: "one-of", options: ["teal", "ochre"], default: "teal" },
    kind: { in: "address", param: "kind", type: "set", options: ["quake", "flood", "storm"], default: [] },
    free: { in: "address", param: "free", type: "set", default: [] },
  };
  test("a value at its default writes nothing, so a page at rest has a clean address", () => {
    expect([R.writeState(D.q!, ""), R.writeState(D.n!, 1), R.writeState(D.on!, false), R.writeState(D.tone!, "teal"), R.writeState(D.kind!, [])]).toEqual([null, null, null, null, null]);
    expect([R.writeState(D.q!, "ren"), R.writeState(D.n!, 2), R.writeState(D.on!, true), R.writeState(D.tone!, "ochre"), R.writeState(D.kind!, ["storm", "quake"]), R.writeState(D.free!, ["b", "a"])]).toEqual(["ren", "2", "1", "ochre", "quake,storm", "a,b"]);
  });
  test("what is written is read back the same", () => {
    for (const [def, v] of [[D.q, "ren"], [D.n, 2.5], [D.on, true], [D.tone, "ochre"], [D.kind, ["quake", "storm"]], [D.free, ["a", "b"]]] as [StateDef, string | number | boolean | string[]][]) expect(R.readState(def, R.writeState(def, v))).toEqual(v);
  });
  test("a missing or bad value is the default, never an error", () => {
    expect([R.readState(D.n!, null), R.readState(D.n!, "abc"), R.readState(D.n!, ""), R.readState(D.n!, "Infinity")]).toEqual([1, 1, 1, 1]);
    expect([R.readState(D.on!, "maybe"), R.readState(D.on!, "true"), R.readState(D.on!, "0")]).toEqual([false, true, false]);
    expect([R.readState(D.tone!, "crimson"), R.readState(D.tone!, "__proto__"), R.readState(D.tone!, "ochre")]).toEqual(["teal", "teal", "ochre"]);
    expect(R.readState(D.kind!, "nope,flood,<script>,quake,flood")).toEqual(["quake", "flood"]);   // known ones only, once each, in the options' order
    expect(R.readState(D.free!, "b,a b,__proto__,a")).toEqual(["__proto__", "a", "b"]);              // names only; a name is a word here, never a key
    expect(R.toggled(["a"], "b")).toEqual(["a", "b"]);
    expect(R.toggled(["a", "b"], "a")).toEqual(["b"]);
  });
  test("the line under a list shown some at a time", () => {
    let got = -1;
    const p = R.pagedLine(20, 6, 6, (n) => { got = n; });
    expect([p.shown.length, p.left, p.total, p.page]).toEqual([6, 14, 20, 6]);
    p.more(); expect(got).toBe(12);
    p.all(); expect(got).toBe(20);
    expect(R.pagedLine(4, 99, 6, () => {}).left).toBe(0);
  });
});

describe("routes", () => {
  const P = () => null;
  const routes: R.GenRoute[] = [{ path: "/lang", Page: P }, { path: "/things/new", Page: P }, { path: "/things/:id", Page: P }, { path: "/a/:x/b/:y", Page: P }];
  test("a path finds its page, and the values of its parameters", () => {
    expect(R.matchRoute(routes, "/lang")?.params).toEqual({});
    expect(R.matchRoute(routes, "/things/new")?.params).toEqual({});
    expect(R.matchRoute(routes, "/things/e%2F7")?.params).toEqual({ id: "e/7" });
    expect(R.matchRoute(routes, "/a/1/b/2")?.params).toEqual({ x: "1", y: "2" });
    for (const none of ["/", "/lang/", "/things", "/things/", "/things/a/b", "/things/%E0%A4%A"]) expect(R.matchRoute(routes, none)).toBeNull();
  });
});

describe("a held page", () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({ id: `r${i}`, mag: (i * 7) % 10, place: `P${String.fromCharCode(84 - i)}` }));
  const held = (page: number, sort: string, seen: { page?: number; sort?: string } = {}) => heldPage(rows, { per: 8, page, sort, onPage: (n) => { seen.page = n; }, onSort: (s) => { seen.sort = s; } });
  test("a page of the rows, in the order asked, with the total and the pages", () => {
    const p = held(2, "-mag");
    expect([p.total, p.pages, p.page, p.per, p.sort, p.dir, p.read, p.busy, p.error]).toEqual([20, 3, 2, 8, "mag", "desc", true, false, null]);
    expect(p.rows.length).toBe(8);
    const all = [...held(1, "-mag").rows, ...p.rows, ...held(3, "-mag").rows].map((r) => r.mag);
    expect(all).toEqual([...all].sort((a, b) => b - a));
    expect(held(1, "").rows.map((r) => r.id).join()).toBe("r0,r1,r2,r3,r4,r5,r6,r7");
    expect(held(1, "place").rows[0]!.place).toBe("PA");
  });
  test("a page past the end is the last; a bad page is the first; go and sortBy say what to keep", () => {
    expect([held(99, "").page, held(0, "").page, held(NaN, "").page, held(2.9, "").page]).toEqual([3, 1, 1, 2]);
    const seen: { page?: number; sort?: string } = {};
    held(1, "mag", seen).go(2); expect(seen.page).toBe(2);
    held(1, "mag", seen).go(99); expect(seen.page).toBe(3);
    held(1, "mag", seen).sortBy("mag"); expect(seen.sort).toBe("-mag");
    held(1, "-mag", seen).sortBy("mag"); expect(seen.sort).toBe("mag");
    held(1, "-mag", seen).sortBy("place"); expect(seen.sort).toBe("place");
    expect(held(1, "__proto__").rows.length).toBe(8);            // an order by a field no row has is the rows' own
  });
});
