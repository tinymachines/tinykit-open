// The built-in themes against the contrast checks (lib/theme.ts checks()), outside the browser: every one passes
// every pairing, including text on a highlight (hit marks and the current row sit on --tint), and the panels' colour
// on a warning fill reads too, since widgets/tc-hold.js writes its "over" and done text in --sheet on --alert.
//   bun test ./test
import { describe, expect, test } from "bun:test";

// lib/theme.ts defines its pref at import (lib/prefs.ts listens on window for other tabs): a bare window will do for the
// import, and is taken away straight after, so the other test files (one process) never meet it
const g = globalThis as { window?: unknown };
const hadWindow = "window" in g;
if (!hadWindow) g.window = { addEventListener() {} };
const { BUILT_IN, checks, contrast, readable } = await import("../src/lib/theme");
if (!hadWindow) delete g.window;

describe("built-in themes", () => {
  for (const t of BUILT_IN) {
    test(`${t.name} passes every check`, () => {
      const failed = checks(t).filter((c) => !c.ok).map((c) => `${c.what} ${c.ratio.toFixed(2)} < ${c.need}`);
      expect(failed).toEqual([]);
      expect(readable(t)).toBe(true);
    });
    test(`${t.name}: text on a highlight is checked, at least 4.5`, () => {
      const c = checks(t).find((x) => x.what === "Text on a highlight");
      expect(c).toBeDefined();
      expect(c!.ratio).toBeGreaterThanOrEqual(4.5);
    });
    test(`${t.name}: the hold button's text (panels' colour) on a warning fill, at least 4.5`, () => {
      expect(contrast(t.colors.sheet, t.colors.alert)).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe("the new pair guards", () => {
  test("a theme whose text fails on its highlight is not readable", () => {
    const paper = BUILT_IN[0];
    const bad = { ...paper, colors: { ...paper.colors, tint: "#5b6774" } };
    expect(checks(bad).find((x) => x.what === "Text on a highlight")!.ok).toBe(false);
    expect(readable(bad)).toBe(false);
  });
});

// A solid button's fill is ink mixed into the panels' colour, as CSS color-mix(in srgb) draws it, and every built-in
// theme's text reads on its deepest (pressed) fill, while the resting fill shows as a shape
test("the solid button's fill: a mix, readable in every theme, and visible on the panel", async () => {
  const { solidFill } = await import("../src/lib/theme");
  const paper = BUILT_IN.find((t) => t.id === "paper")!;
  expect(solidFill(paper, 0)).toBe(paper.colors.sheet.toLowerCase());
  expect(solidFill(paper, 1)).toBe(paper.colors.ink.toLowerCase());
  for (const t of BUILT_IN) {
    expect(checks(t).find((c) => c.id === "inkSolid")!.ok).toBe(true);
    expect(contrast(solidFill(t, 0.14), t.colors.sheet)).toBeGreaterThanOrEqual(1.3);
  }
});

// The zoo's seven kinds (lib/zoodata, the example app's own) hold 3:1 on every built-in theme of their darkness
test("the zoo's kinds on every built-in theme", async () => {
  const { kindProblems } = await import("../src/lib/kinds");
  const { ZOO_KINDS } = await import("../src/lib/zoodata");
  expect(kindProblems(ZOO_KINDS, BUILT_IN)).toEqual([]);
});
