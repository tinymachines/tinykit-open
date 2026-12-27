// The theme's colours for a canvas or a map, read from the tokens and read again whenever the theme changes (a pick,
// a reader's own, or the device's light and dark switching an "auto" pick: the kit fires tc:theme for each).
// lib/theme token(name, fallback) reads one once; this follows. From an app (useInk), some apps' canvases.
//   const c = useTokens(["--ink", "--series1", "--map-sea"]);   // { "--ink": "#141414", ... }; redraw on change
import { useEffect, useMemo, useState } from "react";
import { token } from "../lib/theme";

export function useTokens<K extends string>(names: readonly K[]): Record<K, string> {
  const [bump, setBump] = useState(0);
  useEffect(() => {
    const f = () => setBump((n) => n + 1);
    window.addEventListener("tc:theme", f);
    return () => window.removeEventListener("tc:theme", f);
  }, []);
  const key = names.join(" ");
  return useMemo(() => {
    void bump;
    return Object.fromEntries(key.split(" ").map((n) => [n, token(n, "")])) as Record<K, string>;
  }, [key, bump]);
}
