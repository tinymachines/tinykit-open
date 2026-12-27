// A source's mark: a shape in a hue, the same for that source on every page and every visit, taken from its place in
// the app's own order of sources (`order`; one not in it takes the next free place). Shape and words carry it as well
// as the hue, so a reader who cannot tell two hues apart still can; the hue is mixed toward the theme's ink, so it
// keeps its contrast on any theme. `label` puts the source's short name beside it. From an app's mailboxes; an app's
// sites, an app's channels and tinykit's apps are sources too.
import type { CSSProperties } from "react";

import { PATH, markOf } from "../lib/marks";

export function SourceMark({ id, name, order, label = false }: { id: string; name?: string; order: string[]; label?: boolean }) {
  const m = markOf(id, order), words = name ?? id;
  return (
    <span className={`src-mark${m.hue == null ? " none" : ""}`} style={m.hue == null ? undefined : ({ "--h": m.hue } as CSSProperties)} title={words}>
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d={PATH[m.shape]} fillRule="evenodd" /></svg>
      {label ? <span className="src-mark-name">{words}</span> : <span className="sr-only">{words}</span>}
    </span>
  );
}
