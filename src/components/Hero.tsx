// The top of a front page: the app's mark beside its title and lede, stacked on a phone. The mark follows the theme
// (the app's logoDark on a dark one, when it has one). `mark` gives another picture. From an app's .hb-hero, with
// some apps' the same.
//   <Hero><h1>an app</h1><p className="lede">...</p></Hero>
import type { ReactNode } from "react";
import { app } from "../app";
import { current, isDark, useTheme } from "../lib/theme";

export function Hero({ children, mark, size = 96 }: { children: ReactNode; mark?: string; size?: number }) {
  useTheme();
  const a = app();
  const src = mark ?? (isDark(current()) && a.logoDark ? a.logoDark : a.logo);
  return (
    <div className="tc-hero">
      <img src={src} alt="" width={size} height={size} className="tc-hero-mark" />
      <div>{children}</div>
    </div>
  );
}
