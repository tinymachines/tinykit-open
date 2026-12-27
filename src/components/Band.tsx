// A band in a story's own colours: a feature's hero, or its card, set on the story's own ground with its own ink and
// accent, the same in light and dark (the story's look, not the theme's). The pairs are the app's (defineApp
// `accents`: a ground, an ink, an accent, each six-digit hex), held by lib/kinds.ts and kit check to 7:1 for the ink
// and 4.5:1 for the accent on the ground; inside the band the theme's tokens are the accent's, so the kit's pieces in
// it (a Hero, a Stat, a kicker, a link, a tag) take the story's colours with no colour of their own. An accent the
// app does not name, or one that fails, is the theme's ink block instead.
//
//   <Band accent="tsunami"><Hero><p className="kicker">Investigation</p><h1>Refining Tsunami Records</h1></Hero></Band>
//   <Band accent="tsunami" as="a" href="/articles/..." className="card">...</Band>        a card in a grid3
import type { CSSProperties, ReactNode } from "react";
import { createElement } from "react";
import { app } from "../app";
import { accentOk } from "../lib/kinds";
import { outsideHost, relFor } from "../lib/addressrule";
import { OutsideEnd } from "./OutsideEnd";

/** the style that sets a band's tokens to an accent's, or null when the app has no such accent or it fails */
function accentStyle(id: string): CSSProperties | null {
  if (!accentOk(app().accents, id)) return null;
  const v = (k: string) => `var(--accent-${id}-${k})`;
  return {
    "--ground": v("ground"), "--sheet": v("ground"), "--tint": `color-mix(in srgb, ${v("ink")} 12%, ${v("ground")})`,
    "--ink": v("ink"), "--ink2": v("ink"), "--on-ink": v("ink"), "--mute": v("accent"), "--on-ink-mute": v("accent"),
    "--brand": v("accent"), "--link": v("accent"), "--hi": v("accent"), "--c3": v("accent"),
    "--line": `color-mix(in srgb, ${v("ink")} 28%, ${v("ground")})`,
  } as CSSProperties;
}

export function Band({ accent, as = "div", className, children, ...rest }: {
  accent: string;
  as?: "div" | "section" | "a" | "header" | "article";
  className?: string;
  children: ReactNode;
  href?: string;
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}) {
  const style = accentStyle(accent);
  // a band that is a link to another site tells it nothing of this page
  const rel = as === "a" ? relFor((rest as { href?: string }).href) : undefined, out = as === "a" ? outsideHost((rest as { href?: string }).href) : null;
  return createElement(as, { ...rest, ...(rel ? { rel } : {}), ...(out ? { "data-outside": out } : {}), className: `band ${style ? "accented" : "ink"}${className ? ` ${className}` : ""}`, "data-accent": accent, style: style ?? undefined }, children, out ? createElement(OutsideEnd, { host: out }) : null);
}
