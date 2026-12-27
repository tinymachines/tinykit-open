// An app's own kinds and its stories' accents (its accent-band gap): colours an app names in its config, never in a
// page, each held to contrast here so a theme or a page can never make one unreadable. Plain data in, no DOM:
// lib/theme.ts writes them into the theme's CSS, and kit check (bin/kit.ts) fails an app whose colours do not pass.
//
// A kind (an event's kind: an earthquake, a flood, a solar flare) is a glyph and a colour for light themes and one for
// dark: the glyph and its ring are drawn in the colour, the word always in ink, so the colour is never the only sign
// and needs 3:1 against the panels and the page of every theme of its darkness the app offers.

import type { Theme } from "./theme-types";

export interface Kind {
  /** the kind's name, in the app's own words (app.kinds.<id> in a translation) */
  label: string;
  /** one character drawn in the colour: ◆ ▲ ● ■ ✶ ≋ */
  glyph: string;
  /** six-digit hex on a light theme, and on a dark one */
  light: string;
  dark: string;
}

const HEX = /^#[0-9a-f]{6}$/i;
export const KIND_ID = /^[a-z][a-z0-9_-]{0,30}$/;
const lum = (hex: string) => {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0]! + 0.7152 * v[1]! + 0.0722 * v[2]!;
};
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
const dark = (t: Theme) => lum(t.colors.sheet) < 0.18;

/** A story's own pair: a ground with its ink and an accent, the same in light
 *  and dark (the story's look, not the theme's). Its ink needs 7:1 on its ground, its accent 4.5:1 (a kicker, a number,
 *  a link in it). */
export interface Accent { ground: string; ink: string; accent: string }

export interface KindProblem { kind: string; what: string }

/** What is wrong with the app's kinds on its themes: each colour against the panels and the page of every theme of its
 *  darkness, 3:1 at least, and the shape of each. Empty when all pass. */
export function kindProblems(kinds: Record<string, unknown> | undefined, themes: Theme[]): KindProblem[] {
  const out: KindProblem[] = [];
  for (const [id, raw] of Object.entries(kinds ?? {})) {
    const k = raw as Partial<Kind>;
    if (!KIND_ID.test(id)) { out.push({ kind: id, what: "an id of lower-case letters, digits, _ and -" }); continue; }
    if (typeof k.label !== "string" || !k.label.trim()) out.push({ kind: id, what: "a label" });
    if (typeof k.glyph !== "string" || ![1, 2].includes([...k.glyph].length)) out.push({ kind: id, what: "one character as its glyph (and its variation selector)" });
    for (const side of ["light", "dark"] as const) {
      const c = k[side];
      if (typeof c !== "string" || !HEX.test(c)) { out.push({ kind: id, what: `a six-digit hex ${side} colour` }); continue; }
      for (const t of themes.filter((x) => dark(x) === (side === "dark"))) {
        for (const [where, bg] of [["panels", t.colors.sheet], ["page", t.colors.ground]] as const) {
          const r = ratio(c, bg);
          if (r < 3) out.push({ kind: id, what: `its ${side} colour ${c} on ${t.name}'s ${where} is ${r.toFixed(2)}:1, under 3:1` });
        }
      }
    }
  }
  return out;
}

/** What is wrong with the app's accents: the shape, ink 7:1 and accent 4.5:1 on the ground. */
export function accentProblems(accents: Record<string, unknown> | undefined): KindProblem[] {
  const out: KindProblem[] = [];
  for (const [id, raw] of Object.entries(accents ?? {})) {
    const a = (raw ?? {}) as Partial<Accent>;
    if (!KIND_ID.test(id)) { out.push({ kind: id, what: "an id of lower-case letters, digits, _ and -" }); continue; }
    if (![a.ground, a.ink, a.accent].every((c) => typeof c === "string" && HEX.test(c))) { out.push({ kind: id, what: "a ground, an ink and an accent, each six-digit hex" }); continue; }
    const ink = ratio(a.ink!, a.ground!), acc = ratio(a.accent!, a.ground!);
    if (ink < 7) out.push({ kind: id, what: `its ink ${a.ink} on its ground ${a.ground} is ${ink.toFixed(2)}:1, under 7:1` });
    if (acc < 4.5) out.push({ kind: id, what: `its accent ${a.accent} on its ground ${a.ground} is ${acc.toFixed(2)}:1, under 4.5:1` });
  }
  return out;
}

/** Whether the app has this accent and it passes (else a band is the theme's ink block). */
export function accentOk(accents: Record<string, Accent> | undefined, id: string): boolean {
  return !!accents?.[id] && !accentProblems({ [id]: accents[id] }).length;
}

/** The CSS variables of the accents that pass: --accent-<id>-ground, -ink and -accent (the same on every theme). */
export function accentVars(accents: Record<string, Accent> | undefined): string[] {
  const vars: string[] = [];
  for (const [id, a] of Object.entries(accents ?? {})) {
    if (!accentOk(accents, id)) continue;
    vars.push(`--accent-${id}-ground:${a.ground}`, `--accent-${id}-ink:${a.ink}`, `--accent-${id}-accent:${a.accent}`);
  }
  return vars;
}

/** The CSS variables for a theme: --kind-<id>, the colour for this theme's darkness, or --ink2 for one that fails on
 *  it (said once in the console). */
const said = new Set<string>();
export function kindVars(kinds: Record<string, Kind> | undefined, t: Theme): string[] {
  const vars: string[] = [];
  const probs = kindProblems(kinds, [t]);
  for (const p of probs) if (!said.has(`${p.kind} ${p.what}`) && typeof console === "object") { said.add(`${p.kind} ${p.what}`); console.error(`kit: kind ${p.kind}: ${p.what}`); }
  const bad = new Set(probs.map((p) => p.kind));
  for (const [id, k] of Object.entries(kinds ?? {})) {
    if (!KIND_ID.test(id)) continue;
    vars.push(`--kind-${id}:${bad.has(id) ? "var(--ink2)" : dark(t) ? k.dark : k.light}`);
  }
  return vars;
}

/** One kind's colour on a theme, for a kind a page names itself (KindBadge's `def`): the same test, --ink2 if it fails. */
export function kindColor(k: Kind, t: Theme): string {
  return kindProblems({ x: k }, [t]).length ? "var(--ink2)" : dark(t) ? k.dark : k.light;
}
