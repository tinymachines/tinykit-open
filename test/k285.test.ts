// What an answer must hold (`must:`), how long it may take (`within:`), and a 429 that ends. The states a reader sees
// are held in a browser.
import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeGen } from "../bin/pagelang/gen";
import { fits, LIMIT_TRIES, limitWait } from "../src/lib/pageapi";

function gen(source: string): { fault: string; page: string } {
  const dir = mkdtempSync(join(tmpdir(), "kit-k285-"));
  try {
    mkdirSync(join(dir, "src/pages"), { recursive: true });
    writeFileSync(join(dir, "src/pages/live.page.yaml"), `page:\n  path: /live\n  title: Live\n  description: What is happening now.\ndata:\n  it: { api: /api/v1/it, ${source} }\nlayout:\n  - each: $data.it.events\n    key: id\n    do:\n      - prose: "{$item.title}"\n`);
    try { writeGen(dir); } catch (e) { return { fault: String((e as { what?: string }).what ?? (e as Error).message ?? e), page: "" }; }
    return { fault: "", page: readFileSync(join(dir, "src/gen/pages/Live.tsx"), "utf8") };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

describe("what an answer must hold", () => {
  test("has: there and not null; an empty list, 0, false and empty words are there", () => {
    const must = { has: ["/v"] };
    for (const v of [0, false, "", [], {}]) expect(fits({ v }, undefined, { must })).toBe("ok");
    for (const a of [{ v: null }, {}, [], "words", null]) expect(fits(a, undefined, { must })).toBe("missing");
  });
  test("rows: a list with at least one row; none and no list are told apart", () => {
    const must = { rows: ["/v"] };
    expect(fits({ v: [1] }, undefined, { must })).toBe("ok"); expect(fits({ v: [] }, undefined, { must })).toBe("none");
    for (const a of [{ v: "x" }, { v: { 0: 1 } }, {}]) expect(fits(a, undefined, { must })).toBe("list");
  });
  test("by pointers from what the source gives, the whole of it for an empty one", () => {
    expect(fits({ data: { v: 1 } }, "/data", { must: { has: ["/v"] } })).toBe("ok"); expect(fits({ v: 1 }, "/data", { must: { has: ["/v"] } })).toBe("missing");
    expect(fits([], undefined, { must: { rows: [""] } })).toBe("none"); expect(fits(null, undefined, { must: { has: [""] } })).toBe("missing");
  });
});

describe("a 429 ends", () => {
  test("each wait is twice the last, from what the server names, to a most; then no more", () => {
    expect([1, 2, 3, 4, 5, 6].map((n) => limitWait(1, n))).toEqual([1, 2, 4, 8, 16, null]);
    expect([1, 2, 3, 4, 5, 6].map((n) => limitWait(60, n))).toEqual([60, 120, 240, 300, 300, null]);
    expect(LIMIT_TRIES).toBe(5);
  });
});

describe("a page file's must and within", () => {
  test("are written into the page as they are said, and left out when they are not", () => {
    const g = gen("within: 10, must: { has: [/total], rows: [/events] }");
    expect(g.fault).toBe(""); expect(g.page).toContain(`must: {"has":["/total"],"rows":["/events"]}`); expect(g.page).toContain("within: 10");
    const none = gen("label: it"); expect(none.fault).toBe(""); expect(none.page).not.toContain("must:"); expect(none.page).not.toContain("within:");
  });
  test("refused: a must that says nothing or is no pointer", () => {
    for (const bad of ["[]", "/total", "{}", "{ has: /total }", "{ has: [] }", "{ rows: [3] }"]) expect(gen(`must: ${bad}`).fault).toContain(`"must" is what the answer must hold`);
    expect(gen("must: { has: [total] }").fault).toContain("a pointer is"); expect(gen("must: { has: [/__proto__/x] }").fault).toContain("may not step through"); expect(gen("must: { no: [/x] }").fault).toContain("a source's must");
  });
  test("refused: a within that is not 1 to 120 seconds", () => {
    expect(gen("within: 1").fault).toBe(""); expect(gen("within: 120").fault).toBe("");
    for (const bad of ["0", "0.5", "121", ".nan", ".inf", "\"10\"", "-3"]) expect(gen(`within: ${bad}`).fault).toContain(`"within" is how many seconds`);
  });
});
