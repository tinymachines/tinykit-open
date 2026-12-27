// kit check's vignette step (bin/vignette.ts, the sharing engine's E1): each page opened by a vignette link must read
// what it reads at its own address and state, render, keep the link's address and ask the engine once. The judging,
// without a browser; the example app's kit check runs the whole step in Chrome.
import { expect, test } from "bun:test";
import { checkId, judgeVignettes, type Via } from "../bin/vignette";

const direct = [
  { path: "/", seen: [], failed: [], rendered: true, why: "" },
  { path: "/checker?n=7", seen: ["/api/v1/checker?n=7", "/data/apps.json"], failed: [], rendered: true, why: "" },
];
const via = (o: Partial<Via> & { path: string }): Via => ({ link: `/vignette/${checkId(0)}`, seen: [], rendered: true, why: "", bar: `/vignette/${checkId(0)}`, asked: 1, ...o });

test("the check's ids are the engine's shape", () => {
  expect(checkId(0)).toBe("kc000000");
  expect(checkId(41)).toMatch(/^[a-z0-9]{8}$/);
});

test("every page as at its own address: passes, and says so", () => {
  const r = judgeVignettes(direct, [via({ path: "/" }), via({ path: "/checker?n=7", seen: ["/data/apps.json", "/api/v1/checker?n=7"], link: "/vignette/kc000001", bar: "/vignette/kc000001" })]);
  expect(r).toEqual({ ok: true, lines: ["OK   2 pages opened by a vignette link as at their own address and state, each asking the engine once and keeping the link's address"] });
});

test("a page reading the address itself opens at its default state, and is named with what it read", () => {
  const r = judgeVignettes(direct, [via({ path: "/checker?n=7", seen: ["/api/v1/checker", "/data/apps.json"] })]);
  expect(r.ok).toBe(false);
  expect(r.lines).toEqual(["FAIL /checker?n=7 opened by a vignette link reads /api/v1/checker (not at its own address), not /api/v1/checker?n=7: it reads the address itself; read it through the kit (usePath, useSearch, here() from lib/router)"]);
});

test("not rendering, asking twice, and leaving the link's address each fail, named", () => {
  const r = judgeVignettes(direct, [
    via({ path: "/", rendered: false, why: "shows not-here" }),
    via({ path: "/checker?n=7", seen: direct[1]!.seen, asked: 2, bar: "/checker?n=7" }),
  ]);
  expect(r.lines).toEqual([
    "FAIL / opened by a vignette link (/vignette/kc000000) does not render: shows not-here",
    "FAIL /checker?n=7 opened by a vignette link asked the engine 2 times, not once (each ask is a click)",
    "FAIL /checker?n=7 opened by a vignette link left its address for /checker?n=7: the address bar keeps the link's (navigate with the state the page opened with changes nothing)",
  ]);
});

test("a page not opened at its own address cannot be compared, and fails", () => {
  expect(judgeVignettes([], [via({ path: "/zoo" })]).lines).toEqual(["FAIL /zoo was not opened at its own address to compare"]);
  expect(judgeVignettes([], [])).toEqual({ ok: true, lines: [] });
});

test("a link opened a second time (v0.3.316) is noted with why, and judged on the second opening", () => {
  const r = judgeVignettes(direct, [via({ path: "/", again: "did not open: Error: net::ERR_CERT_VERIFIER_CHANGED at http://x/vignette/kc000000/q" })]);
  expect(r.ok).toBe(true);
  expect(r.lines[0]).toBe("note / opened by a vignette link (/vignette/kc000000) was opened a second time; the first time: did not open: Error: net::ERR_CERT_VERIFIER_CHANGED at http://x/vignette/kc000000/q");
});
