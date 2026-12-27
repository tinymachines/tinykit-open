// The link rule (K1b; docs/buttons.md "Links") is in the check every app runs: bin/outside.ts, the page pass of kit
// check and kit live, measures links with bin/linktargets.ts, fails on one of the kit's own parts that a press does
// not land on over 44 px, and notes an app's own. That the gate fails what it should is held in Chrome, by running it
// on pages made to fail it (after QA switched it off three ways unseen). Here: the numbers, the kit's own parts, and
// that each has its rule in the kit's styles.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { KIT_LINK_PARTS, LINK_MIN, LINK_MIN_WIDE, OWN_LINKS_FAIL_FROM, linkTargets, ownLinksFail } from "../bin/linktargets";

const kit = join(import.meta.dir, "..");
const outside = readFileSync(join(kit, "bin/outside.ts"), "utf8");
const base = readFileSync(join(kit, "src/styles/base.css"), "utf8"), controls = readFileSync(join(kit, "src/styles/controls.css"), "utf8");

test("the least height is 44 px, in one place, and the page pass gives it to the measurement", () => {
  expect([LINK_MIN, LINK_MIN_WIDE]).toEqual([44, 24]);
  expect(linkTargets.toString()).toMatch(/^function linkTargets\(kitParts, min = 44, minWide = 24, most = 600\)/);
  expect(outside.match(/page\.evaluate\(linkTargets, KIT_LINK_PARTS, LINK_MIN, LINK_MIN_WIDE\)/g)?.length).toBe(2);   // at a phone's width, and at 1280 px
  expect(outside).not.toMatch(/evaluate\(linkTargets[^\n]*\.catch\(/);   // a measurement that throws is not swallowed
  expect(outside).toMatch(/return \{ ok: [^\n]*lkKit\.length === 0 && links\.threw\.length === 0[^\n]*, lines \};/);
});

test("the kit's own parts are named, and each has its rule in the kit's styles", () => {
  expect(KIT_LINK_PARTS.split(/, (?![^(]*\))/)).toEqual([".records li:not(:has(> a ~ a, > * a)) > a:not([class])", "table.data td > a:only-child:not([class])", "a.standalone", ".crumbs a", ".tc-head a", ".tc-foot a", ".geo-pop a", ".graph-panel a", "a.card", "a.pic-card"]);
  // the room: a box of the link's lines that reaches through its row's padding, and the row's padding to hold it
  expect(base).toContain(".records li > a:not([class]), table.data td > a:only-child:not([class]) { display: inline-block; --room: 11px; --room: max(11px, calc((44px - 1lh) / 2)); padding-block: var(--room); margin-block: calc(-1 * var(--room)); min-width: 24px; }");
  expect(base).toContain("table.data tr:where(:has(> td > a:only-child:not([class]))) > td { padding-block: 11px; padding-block: max(11px, calc((44px - 1lh) / 2)); }");
  expect(base).toContain(".records li:has(> a ~ a, > * a) > a:not([class]) { padding-block: 0; margin-block: 0; }");
  expect(base.match(/td:has\(> a:only-child:not\(\[class\]\)\) \{ padding-block: 11px;/g)?.length).toBe(2);   // a card's cell, on a phone and always
  // v0.3.264's padding on an inline link, with no room made for it, is gone
  expect(base).not.toMatch(/table\.data td a \{ padding-block/);
  expect(base).not.toMatch(/\.records li > a \{ padding-block/);
  expect(controls).toContain("a.standalone { display: inline-flex; align-items: center; min-height: 44px; min-width: 24px; }");
  expect(base).toContain(".crumbs a { display: inline-flex; align-items: center; min-height: 44px; min-width: 24px; }");
});

test("the rule is written down, with what the kit does and what an app does", () => {
  const doc = readFileSync(join(kit, "docs/buttons.md"), "utf8");
  for (const said of ["## Links", "| alone on its line | a target | a press lands on it over 44 px or more, and it is 24 px wide or more |", "| in a breadcrumb | a target | the same, whatever words stand beside it |", "| with words beside it on its line | in running text |", "**What an app does itself:**", 'takes `class="standalone"`', "where a press lands", "A breadcrumb's links get no exemption", "24 px wide or more"]) expect(doc).toContain(said);
});

test("an app's own short links fail the check from the release after the ruling was said, and not before", () => {
  expect(OWN_LINKS_FAIL_FROM).toBe("0.3.268");
  expect(["0.3.266", "0.3.267", "0.2.999"].map((v) => ownLinksFail(v))).toEqual([false, false, false]);
  expect(["0.3.268", "0.3.269", "0.3.300", "0.4.0", "1.0.0"].map((v) => ownLinksFail(v))).toEqual([true, true, true, true, true]);
  // the page pass decides by this kit's own version unless it is told, and the failure is part of its answer
  expect(outside).toContain("ownFail: boolean = ownLinksFail(KIT_VERSION)");
  expect(outside).toContain("!(ownFail && lkOwn.length > 0)");
  expect(linkTargets.toString()).toContain('a.closest("nav, .crumbs")');
});
