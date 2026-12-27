// An app's kinds: each colour 3:1 on the panels and the page of every theme of its darkness, the shape of each, the
// CSS a theme carries (--ink2 for one that fails on it), and the zoo's seven (on every built-in theme in
// test/theme.test.ts).
import { describe, expect, test } from "bun:test";
import { accentOk, accentProblems, accentVars, kindColor, kindProblems, kindVars } from "../src/lib/kinds";
import { ZOO_KINDS } from "../src/lib/zoodata";
import type { Theme } from "../src/lib/theme-types";

// two themes as lib/theme.ts has them (Paper and Night's panels and page), so this file never loads lib/theme.ts: it
// reads window at import, and a stand-in here would be the one lib/prefs listens on for every test file after it. The
// zoo's seven on every built-in theme are held in test/theme.test.ts.
const colors = (sheet: string, ground: string) => ({ sheet, ground }) as unknown as Theme["colors"];
const paper: Theme = { id: "paper", name: "Paper", colors: colors("#f7f9fa", "#e2e7eb") };
const night: Theme = { id: "night", name: "Night", colors: colors("#18222e", "#0f1620") };

describe("an app's kinds", () => {
  test("the zoo's seven pass on Paper and Night", () => {
    expect(kindProblems(ZOO_KINDS, [paper, night])).toEqual([]);
  });
  test("a colour under 3:1 on a theme of its darkness is said, with the ratio and where", () => {
    const p = kindProblems({ pale: { label: "Pale", glyph: "○", light: "#cccccc", dark: "#333333" } }, [paper, night]);
    expect(p.map((x) => x.what.replace(/ is [\d.]+:1, under 3:1$/, ""))).toEqual(["its light colour #cccccc on Paper's panels", "its light colour #cccccc on Paper's page",
      "its dark colour #333333 on Night's panels", "its dark colour #333333 on Night's page"]);
    expect(p.every((x) => /is \d\.\d\d:1, under 3:1$/.test(x.what))).toBe(true);
  });
  test("a kind's shape: an id, a label, one glyph, two hex colours", () => {
    const p = kindProblems({ "Bad Id": {}, ok: { label: "", glyph: "ab c", light: "red", dark: "#123" } }, [paper]);
    expect(p.map((x) => `${x.kind}: ${x.what}`)).toEqual(["Bad Id: an id of lower-case letters, digits, _ and -", "ok: a label",
      "ok: one character as its glyph (and its variation selector)", "ok: a six-digit hex light colour", "ok: a six-digit hex dark colour"]);
    expect(kindProblems({ solar_wind: { label: "Solar wind", glyph: "↝", light: "#1d5fa8", dark: "#7fb4ff" } }, [paper, night])).toEqual([]);
  });
  test("a theme's CSS: the colour of its darkness, --ink2 for one that fails on it", () => {
    const k = { a: { label: "A", glyph: "◆", light: "#1d5fa8", dark: "#7fb4ff" }, b: { label: "B", glyph: "■", light: "#cccccc", dark: "#7fb4ff" } };
    const err = console.error; console.error = () => {};
    try {
      expect(kindVars(k, paper)).toEqual(["--kind-a:#1d5fa8", "--kind-b:var(--ink2)"]);
      expect(kindVars(k, night)).toEqual(["--kind-a:#7fb4ff", "--kind-b:#7fb4ff"]);
    } finally { console.error = err; }
    expect(kindColor(k.a, night)).toBe("#7fb4ff");
    expect(kindColor(k.b, paper)).toBe("var(--ink2)");
  });
});

// A story's own pair, ink 7:1 and accent 4.5:1 on its ground, the same on every theme
describe("an app's accents", () => {
  const EX = { tsunami: { ground: "#0b2a3c", ink: "#f2f7fa", accent: "#7fd3e6" }, quake: { ground: "#2a1a0e", ink: "#fbf3ea", accent: "#f0a050" } };
  test("the example's two pass, and their CSS is the same whatever the theme", () => {
    expect(accentProblems(EX)).toEqual([]);
    expect(accentVars(EX)).toEqual(["--accent-tsunami-ground:#0b2a3c", "--accent-tsunami-ink:#f2f7fa", "--accent-tsunami-accent:#7fd3e6",
      "--accent-quake-ground:#2a1a0e", "--accent-quake-ink:#fbf3ea", "--accent-quake-accent:#f0a050"]);
    expect([accentOk(EX, "tsunami"), accentOk(EX, "nope")]).toEqual([true, false]);
  });
  test("an ink under 7:1 or an accent under 4.5:1 fails, and is left out of the CSS", () => {
    const bad = { dim: { ground: "#333333", ink: "#999999", accent: "#666666" }, shape: { ground: "red", ink: "#fff", accent: "#000000" } };
    expect(accentProblems(bad).map((p) => `${p.kind}: ${p.what.replace(/ is [\d.]+:1/, "")}`)).toEqual([
      "dim: its ink #999999 on its ground #333333, under 7:1", "dim: its accent #666666 on its ground #333333, under 4.5:1",
      "shape: a ground, an ink and an accent, each six-digit hex"]);
    expect(accentVars(bad)).toEqual([]);
    expect(accentOk(bad, "dim")).toBe(false);
  });
});

