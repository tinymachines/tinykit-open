// A list read from the server a page at a time: the page and the sort as the address keeps them, the pages a total
// makes, the address a page is asked at; and the zoo's made-up server (lib/zoodata.ts), which the zoo's specimen and
// the example's check read.
import { describe, expect, test } from "bun:test";
import { pageAddress, pagesOf, parsePage, parseSort, sortParam } from "../src/lib/serverpage";
import { catalogue, quakeServer } from "../src/lib/zoodata";

describe("the page and the sort in the address", () => {
  test("a page is a whole number from 1, anything else page 1", () => {
    expect([parsePage("7"), parsePage(null), parsePage("0"), parsePage("-2"), parsePage("2.5"), parsePage("x"), parsePage("")]).toEqual([7, 1, 1, 1, 1, 1, 1]);
  });
  test("a sort is a key, a minus before it for high to low; anything else the fallback", () => {
    expect(parseSort("-mag")).toEqual({ sort: "mag", dir: "desc" });
    expect(parseSort("place")).toEqual({ sort: "place", dir: "asc" });
    expect(parseSort(null, "-time")).toEqual({ sort: "time", dir: "desc" });
    expect(parseSort("<script>", "-time")).toEqual({ sort: "time", dir: "desc" });
    expect(parseSort(null)).toEqual({ sort: "", dir: "asc" });
    expect([sortParam("mag", "desc"), sortParam("mag", "asc"), sortParam("", "desc")]).toEqual(["-mag", "mag", ""]);
  });
  test("pages: at least one, the last part page counted", () => {
    expect([pagesOf(11112, 25), pagesOf(25, 25), pagesOf(26, 25), pagesOf(0, 25), pagesOf(-1, 25)]).toEqual([445, 1, 2, 1, 1]);
  });
  test("the address a page is asked at keeps the source's own query", () => {
    expect(pageAddress("/api/v1/slots?kind=eq", { page: 3, per: 25, sort: "mag", dir: "desc" })).toBe("/api/v1/slots?kind=eq&page=3&per=25&sort=-mag");
    expect(pageAddress("/api/v1/slots", { page: 1, per: 50, sort: "", dir: "asc" })).toBe("/api/v1/slots?page=1&per=50");
  });
});

describe("the zoo's made-up server", () => {
  test("11,112 earthquakes, the same on every build, 445 pages of 25", async () => {
    const a = catalogue(), b = catalogue();
    expect(a.length).toBe(11112);
    expect(a.slice(0, 3)).toEqual(b.slice(0, 3));
    const p1 = await quakeServer({ page: 1, per: 25, sort: "time", dir: "desc" }, new AbortController().signal);
    expect([p1.total, p1.rows.length, p1.rows[0]!.n]).toEqual([11112, 25, 1]);
    const last = await quakeServer({ page: 445, per: 25, sort: "time", dir: "desc" }, new AbortController().signal);
    expect([last.rows.length, last.rows.at(-1)!.n]).toEqual([12, 11112]);
  });
  test("sorted as asked, ties by number", async () => {
    const hi = await quakeServer({ page: 1, per: 25, sort: "mag", dir: "desc" }, new AbortController().signal);
    const mags = hi.rows.map((r) => r.mag);
    expect(mags).toEqual([...mags].sort((x, y) => y - x));
    const lo = await quakeServer({ page: 1, per: 5, sort: "mag", dir: "asc" }, new AbortController().signal);
    expect(lo.rows[0]!.mag).toBeLessThanOrEqual(lo.rows[4]!.mag);
  });
  test("an abort ends the read", async () => {
    const ac = new AbortController();
    const got = quakeServer({ page: 1, per: 25, sort: "", dir: "asc" }, ac.signal);
    ac.abort();
    await expect(got).rejects.toThrow();
  });
});
