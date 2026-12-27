// The action button (styles/action-button.css) and its colours in every built-in theme (lib/theme actionColors), the
// five icons it came with (lib/icons), and two of the three fixes an app carried for the kit: the dial's unit never
// under 11px (widgets/tc-dial.js) and the fold's chevron (styles/base.css).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BUILT_IN, actionColors, checks, contrast, css } from "../src/lib/theme";
import { ICONS, svgIcon } from "../src/lib/icons";
import { iconMarkup } from "../src/lib/macros";
import { defineApp } from "../src/app";

defineApp({ name: "actionbtn", title: "Action button", tagline: "t", site: "https://example.invalid", logo: "/logo.svg" } as Parameters<typeof defineApp>[0]);

const src = (f: string) => readFileSync(join(import.meta.dir, "../src", f), "utf8");
const AB = src("styles/action-button.css");

describe("the action button's style", () => {
  test("every app has it: controls.css brings it in, first", () => {
    expect(src("styles/controls.css")).toMatch(/^\/\*[\s\S]*?\*\/\n\/\*[^\n]*\*\/\n@import "\.\/action-button\.css";/);
  });
  test("a 40px square in a 44px box, the box never under 44px", () => {
    expect(AB).toContain("--ab-size: var(--action-size, 40px)");
    expect(AB).toContain("--ab-box: max(var(--action-target, 44px), var(--ab-size))");
    expect(AB).toMatch(/width: var\(--ab-box\); height: var\(--ab-box\)/);
  });
  test("its tokens are read with a fallback and never set on the button, so a parent can set them", () => {
    expect(AB.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/--action-[a-z-]+\s*:/);
    for (const k of ["size", "target", "radius", "rim-w", "ground", "ink", "rim", "accent", "gap"]) expect(AB).toContain(`var(--action-${k},`);
  });
  test("names nothing of an app, and every :hover is under @media (hover: hover)", () => {
    expect(AB).not.toMatch(/gp-|--gp/i);
    const rules = AB.replace(/\/\*[\s\S]*?\*\//g, "");
    const block = rules.match(/@media \(hover: hover\) \{[\s\S]*?\n\}/)?.[0] ?? "";
    const outside = rules.replace(block, "");
    expect(block).toContain(":hover");
    expect(outside).not.toContain(":hover");
  });
  test("where it leads, or pressed in: the accent and a bar, not colour alone", () => {
    expect(AB).toMatch(/\[aria-current="page"\]::after, \.action-btn\[aria-pressed="true"\]::after \{ opacity: 1; \}/);
  });
});

describe("its colours in every built-in theme", () => {
  for (const t of BUILT_IN) test(t.id, () => {
    const a = actionColors(t);
    expect(a.ground).toBe(t.colors.brandBg);
    expect(a.ink).toBe(t.colors.onInk);
    expect(contrast(a.ink, a.ground)).toBeGreaterThanOrEqual(3);
    expect(contrast(a.accent, a.ground)).toBeGreaterThanOrEqual(3);
    expect(checks(t).filter((c) => c.id.startsWith("action")).every((c) => c.ok)).toBe(true);
    const v = css(t, 1, "serif");
    for (const k of ["ground", "ink", "rim", "accent"]) expect(v).toContain(`--action-${k}:${a[k as keyof typeof a]}`);
  });
  test("Paper's navy takes the duck's yellow, the teal there is under 4.5 to 1", () => {
    expect(actionColors(BUILT_IN.find((t) => t.id === "paper")!).accent).toBe("#f9c310");
  });
});

describe("the five icons it came with", () => {
  const FRAME = svgIcon("").replace("</svg>", "");
  for (const k of ["home", "share", "search", "music", "tower"] as const) test(k, () => {
    if (k === "home") { expect(ICONS.home).toMatch(/d="M19\.35 9\.45 /); }
    const s = ICONS[k];
    expect(s.startsWith(FRAME)).toBe(true);                  // 24 viewBox, 2px round strokes, currentColor
    expect(iconMarkup(s)).toBe(s);                           // a Macro's icon takes it as it is
    expect(s).not.toMatch(/#[0-9a-f]{3,6}|rgb\(/i);          // no colour of its own
    // drawn in the frame: every absolute place (a path's moves are relative, so its d is left out)
    const at = [...s.matchAll(/\b(?:cx|cy|x1|y1|x2|y2|points)="([^"]+)"/g)].flatMap((m) => m[1]!.split(/[\s,]+/).map(Number));
    expect(at.length > 0 || k === "home").toBe(true);   // home is one path, its first move checked above
    expect(at.every((n) => n >= 0 && n <= 24)).toBe(true);
  });
  test("each says where it came from, and the set's licence", () => {
    const f = src("lib/icons.ts");
    for (const n of ["447663", "447786", "447779", "447716"]) expect(f).toContain(n);
    expect(f).toContain("PD licence (CC0 1.0");
  });
});

describe("two fixes an app carried for the kit", () => {
  test("the dial's unit is 9% of the knob and never under 11px", () => {
    expect(src("widgets/tc-dial.js")).toContain(".read small { font: 600 max(11px, calc(var(--size) * .09))/1.2");
  });
  test("a fold has a chevron at its summary's end, down closed and up open", () => {
    const b = src("styles/base.css");
    expect(b).toMatch(/details\.fold > summary::after \{ content: ""; [^}]*rotate\(45deg\); \}/);
    expect(b).toMatch(/details\.fold\[open\] > summary::after \{ transform: translateY\(2px\) rotate\(-135deg\); \}/);
  });
});
