// K276, what needs no browser.
//
//   1. arithmetic in an expression (+ - * /): the map only where 5 percent of a kind's slots are located;
//   2. a count of rows that match: every match of a source made from another (`all: true`), counted;
//   3. an api address that takes a value from another source's data.
//
// holds 1 and 3 in a browser.
import { afterAll, describe as group, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseExpr } from "../bin/pagelang/expr";
import { PageFault } from "../bin/pagelang/fault";
import { writeGen } from "../bin/pagelang/gen";
import { readPage } from "../bin/pagelang/read";
import * as R from "../src/lib/pagerun";

const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
const page = (data: string, layout: string) => `page:\n  path: /dex/:kind\n  title: T\n  description: D\ndata:\n  kinds: { api: /api/v1/dex/kinds, label: the kinds }\n  kind: { from: $data.kinds, where: $item.kind == $param.kind }\n${data}state:\n  q: { type: text }\n  n: { type: number, default: 2 }\n  on: { type: flag }\nlayout:\n${layout}`;
const reads = (data: string, layout: string) => readPage(page(data, layout), "src/pages/roster.page.yaml", "roster");
const fault = (data: string, layout: string): string => { try { reads(data, layout); } catch (e) { if (e instanceof PageFault) return e.what; throw e; } return "no fault: it read"; };
const said = (src: string): string => { try { parseExpr(src); } catch (e) { return e instanceof Error ? e.message : String(e); } return "it parsed"; };
function app(text: string): string {
  const dir = mkdtempSync(join(tmpdir(), "kit-k276-")); temps.push(dir);
  mkdirSync(join(dir, "src/pages"), { recursive: true });
  writeFileSync(join(dir, "src/pages/roster.page.yaml"), text);
  writeGen(dir);
  return readFileSync(join(dir, "src/gen/pages/Roster.tsx"), "utf8");
}
const P = (root: string, ...path: string[]) => ({ op: "path", root, path });

group("item 1: arithmetic", () => {
  test("the four operations, * and / before + and -, each from left to right, all before a comparison", () => {
    expect(parseExpr("$item.a + 2 * $item.b")).toEqual({ op: "+", a: P("item", "a"), b: { op: "*", a: { op: "lit", value: 2 }, b: P("item", "b") } });
    expect(parseExpr("10 - 4 - 3")).toEqual({ op: "-", a: { op: "-", a: { op: "lit", value: 10 }, b: { op: "lit", value: 4 } }, b: { op: "lit", value: 3 } });
    expect(parseExpr("12 / 4 / 3")).toEqual({ op: "/", a: { op: "/", a: { op: "lit", value: 12 }, b: { op: "lit", value: 4 } }, b: { op: "lit", value: 3 } });
    expect(parseExpr("(1 + 2) * 3")).toEqual({ op: "*", a: { op: "+", a: { op: "lit", value: 1 }, b: { op: "lit", value: 2 } }, b: { op: "lit", value: 3 } });
    // the 5 percent rule, as a page file writes it
    expect(parseExpr("$data.kind.n_located * 20 >= $data.kind.n_slots and $data.kind.n_located >= 25")).toMatchObject({ op: "and", a: { op: ">=", a: { op: "*" }, b: P("data", "kind", "n_slots") }, b: { op: ">=" } });
    // arithmetic on the right of a comparison, and of in
    expect(parseExpr("$item.a >= $item.b * 2 + 1")).toEqual({ op: ">=", a: P("item", "a"), b: { op: "+", a: { op: "*", a: P("item", "b"), b: { op: "lit", value: 2 } }, b: { op: "lit", value: 1 } } });
    expect(parseExpr("$item.a in $item.b + 1")).toMatchObject({ op: "in", b: { op: "+" } });
    // a "-" is a number's sign at the start and after an operator, and a subtraction after a value
    expect(parseExpr("-3")).toEqual({ op: "lit", value: -3 });
    expect(parseExpr("$item.a - 3")).toEqual({ op: "-", a: P("item", "a"), b: { op: "lit", value: 3 } });
    expect(parseExpr("$item.a -3")).toEqual({ op: "-", a: P("item", "a"), b: { op: "lit", value: 3 } });
    expect(parseExpr("($item.a) -3")).toEqual({ op: "-", a: P("item", "a"), b: { op: "lit", value: 3 } });
    expect(parseExpr("3 - -2")).toEqual({ op: "-", a: { op: "lit", value: 3 }, b: { op: "lit", value: -2 } });
    expect(parseExpr("2 * -3")).toEqual({ op: "*", a: { op: "lit", value: 2 }, b: { op: "lit", value: -3 } });
    expect(parseExpr("count($data.kinds) / 4 > 1")).toMatchObject({ op: ">", a: { op: "/", a: { op: "count" } } });
    expect(parseExpr("$item.n in [1 + 1, 4]")).toMatchObject({ op: "in", b: { op: "list", items: [{ op: "+" }, { op: "lit", value: 4 }] } });
  });
  test("what is still no expression", () => {
    for (const no of ["1 +", "* 2", "1 + + 2", "$item.a ** 2", "1 % 2", "$item.a++", "1 = 2"]) expect(said(no)).not.toBe("it parsed");
    expect(said("1 % 2")).toContain("An expression is a path ($data.name, $state.name, $item.field, $param.name), a number, 'words', true, false, null, a [list], == != < <= > >=, + - * /, and, or, not, in, contains, count() and sum()");
    // a run of them is held to the bound nesting is held to: what is written from it is one level deeper each
    expect(said(Array.from({ length: 40 }, () => "1").join(" + "))).toContain("it has more than 24 operations of arithmetic");
    expect(said(Array.from({ length: 20 }, () => "1").join(" + "))).toBe("it parsed");
  });
  test("numbers only: words, a list or a flag on either side is a fault with its line", () => {
    const when = (e: string) => fault("", `  - when: "${e}"\n    do:\n      - prose: x\n`);
    expect(when("$state.n * 20 >= $data.kind.n_slots")).toBe("no fault: it read");
    expect(when("$state.q + 1 > 2")).toContain("\"+\" works on numbers, and one side of it is words");
    expect(when("$state.on * 2 > 1")).toContain("\"*\" works on numbers, and one side of it is true or false");
    expect(when("[1, 2] - 1 > 0")).toContain("\"-\" works on numbers, and one side of it is a list");
    expect(when("'5' / 2 > 1")).toContain("\"/\" works on numbers, and one side of it is words");
    expect(when("$data.nope.n * 2 > 1")).toContain("\"$data.nope\" names no source of this page");
  });
  test("worked out at run time: nothing where a number is missing, and nothing for a division by 0", () => {
    expect([R.add(2, 3), R.sub(2, 3), R.mul(2, 3), R.div(6, 3)]).toEqual([5, -1, 6, 2]);
    expect(R.mul("12", "2.5")).toBe(30);                    // numbers written as words are numbers
    for (const missing of [null, undefined, "", "many", true, [1], {}]) { expect(R.mul(missing, 20)).toBeNull(); expect(R.add(1, missing)).toBeNull(); }
    expect(R.div(1, 0)).toBeNull();
    expect(R.mul(1e308, 10)).toBeNull();
    // so a rule worked out from a count that is not there does not hold, either way round
    expect(R.ge(R.mul(null, 20), 100)).toBe(false);
    expect(R.lt(R.mul(null, 20), 100)).toBe(false);
    expect(R.truthy(R.sub(5, 5))).toBe(false);
    expect(R.ge(R.mul(1300, 20), 22219)).toBe(true);        // 1,300 of 22,219 located: more than 5 percent
    expect(R.ge(R.mul(1000, 20), 22219)).toBe(false);
  });
  test("what the compiler writes, in a condition, in words and as a source's own condition", () => {
    const src = app(page("  pins:\n    api: \"/api/v1/dex/{$param.kind}/pins\"\n    when: $data.kind.n_located >= 25 and $data.kind.n_located * 20 >= $data.kind.n_slots\n",
      "  - prose: \"{$data.kind.n_slots - $data.kind.n_located|number} have no place.\"\n  - when: count($data.pins.pins) >= 25\n    do:\n      - prose: Map\n"));
    expect(src).toContain(`(R.ge(R.get(DATA.kind, ["n_located"]), 25) && R.ge(R.mul(R.get(DATA.kind, ["n_located"]), 20), R.get(DATA.kind, ["n_slots"]))) ? A.apiAddress(`);
    expect(src).toContain(`R.fmt.number(R.sub(R.get(DATA.kind, ["n_slots"]), R.get(DATA.kind, ["n_located"])))`);
    // a sum alone as a condition is a yes or a no, as a path alone is: nothing and 0 are no
    const alone = app(page("", "  - when: $state.n - 2\n    do:\n      - prose: More than two\n  - when: not ($state.n * 0)\n    do:\n      - prose: Nought\n"));
    expect(alone).toContain("R.truthy(R.sub(state.n, 2))");
    // (the not of a sum is that it is 0, so nothing is neither a yes nor, under not, a yes. Until then this line held
    // "!R.truthy(R.mul(state.n, 0))", which was so for nothing.)
    expect(alone).toContain("R.eq(R.mul(state.n, 0), 0)");
  });
});

group("item 2: a count of rows that match", () => {
  test("every match of a source made from another, as a list", () => {
    const d = reads("  big: { from: $data.kinds, where: $item.n_slots >= 1000, all: true }\n", "  - prose: \"{count($data.big)|number} large kinds\"\n").data.big;
    expect(d).toMatchObject({ kind: "from", all: true, where: { op: ">=" } });
    expect(fault("  big: { from: $data.kinds, key: a, all: true }\n", "  - prose: x\n")).toContain("\"all\" is true or false, and goes with \"where\": every item that matches, as a list, where \"where\" alone is the first of them");
    expect(fault("  big: { from: $data.kinds, where: $item.n > 1, all: yes please }\n", "  - prose: x\n")).toContain("\"all\" is true or false, and goes with \"where\"");
    const src = app(page("  big: { from: $data.kinds, where: $item.n_slots >= 1000, all: true }\n", "  - prose: \"{count($data.big)|number} large kinds\"\n  - each: $data.big\n    do:\n      - prose: \"{$item.kind}\"\n"));
    expect(src).toContain(`DATA.big = R.each(DATA.kinds, { where: (item) => R.ge(R.get(item, ["n_slots"]), 1000) });`);
    expect(src).toContain(`R.fmt.number(R.count(DATA.big))`);
    // the pick itself: every match, in the list's own order; none is an empty list, which counts as 0
    const kinds = [{ kind: "eq", n: 22219 }, { kind: "flare", n: 12 }, null, { kind: "tor", n: 70000 }];
    expect(R.each(kinds, { where: (x) => R.ge(R.get(x, ["n"]), 1000) })).toEqual([{ kind: "eq", n: 22219 }, { kind: "tor", n: 70000 }]);
    expect(R.count(R.each(kinds, { where: () => false }))).toBe(0);
  });
});

group("item 3: an api address that takes a value from another source's data", () => {
  test("a value of another source's data, in the path and in the query; never the source's own", () => {
    expect(() => reads("  about: { api: \"/api/v1/family/{$data.kind.family}\", query: { since: $data.kind.first_year } }\n", "  - prose: \"{$data.about.note}\"\n")).not.toThrow();
    expect(fault("  about: { api: \"/api/v1/family/{$data.about.next}\" }\n", "  - prose: x\n")).toContain("a value in an api source's path is read before the source is asked, so it cannot come from the source's own answer ($data.about)");
    expect(fault("  about: { api: /api/v1/about, query: { after: $data.about.cursor } }\n", "  - prose: x\n")).toContain("the query value \"after\" is read before the source is asked, so it cannot come from the source's own answer ($data.about)");
    expect(fault("  about: { api: \"/api/v1/family/{$data.nope.family}\" }\n", "  - prose: x\n")).toContain("\"$data.nope\" names no source of this page");
    // one step: a source that takes a value from one that itself waits
    expect(fault("  a: { api: \"/api/v1/a/{$data.kind.family}\" }\n  b: { api: \"/api/v1/b/{$data.a.id}\" }\n", "  - prose: x\n")).toContain("comes from \"a\", which itself waits on another source: one step is as far as it goes");
    // a value of a row, or anything worked out, is still refused
    expect(fault("  about: { api: \"/api/v1/family/{$item.family}\" }\n", "  - prose: x\n")).toContain("and nothing else");
  });
  test("what the compiler writes: nothing asked until that answer is here, the value one encoded part of the address", () => {
    const src = app(page("  about: { api: \"/api/v1/family/{$data.kind.family}\", query: { since: $data.kind.first_year }, label: the family }\n", "  - prose: \"{$data.about.note}\"\n"));
    expect(src).toContain(`const api_about = A.useApi(api_kinds.has ? A.apiAddress(["/api/v1/family/", [R.get(DATA.kind, ["family"])]], { since: R.get(DATA.kind, ["first_year"]) }) : undefined, { map: true });`);
    // the line of the source it waits on stands above the block, and the block waits for both
    expect(src).toContain("{api_about.has && api_kinds.has ? (");
    // a page whose address rests on data declares no read: what is asked is not known until the data is here
    expect(readFileSync(join(temps.at(-1)!, "src/gen/pages.ts"), "utf8")).not.toContain("reads:");
  });
});
