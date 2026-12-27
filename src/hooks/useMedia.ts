// Whether a media query holds, followed as it changes: a page that lays itself out differently by width (beyond what
// its CSS can do) or asks for less motion. False where there is no matchMedia (a test). From an app's reading view,
// which kept a copy.
//   const wide = useMedia("(min-width: 1200px)");   const still = useMedia("(prefers-reduced-motion: reduce)");
import { useEffect, useState } from "react";

const holds = (q: string) => typeof matchMedia === "function" && matchMedia(q).matches;

export function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => holds(query));
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const m = matchMedia(query), f = () => setOn(m.matches);
    f();
    m.addEventListener("change", f);
    return () => m.removeEventListener("change", f);
  }, [query]);
  return on;
}
