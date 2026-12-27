// A timeline: things that happened, newest first, one column, each its time, a title, a line under it and a tag in a
// tone. The order is the component's: items are sorted by `when` (a moment written as ISO words, "T09:00:00Z" or ""),
// the newest at the top, and one whose
// `when` is no moment keeps its place after the rest. `said` is the time as the reader reads it ("16 Dec, 9:00",
// a page file's {$item.when|date}); the `when` itself when left out. A rule down the left joins the items; the tone
// is a tag's word in a box, never colour alone; a tone the kit lacks is grey.
//
//   <Timeline label="The pump" items={[{ when: "2026-12-14", title: "Serviced", tag: "done", tone: "teal" }]} />
import type { ReactNode } from "react";
import { Tag, type Tone } from "./Tag";

const TONES: readonly Tone[] = ["blue", "ochre", "teal", "grey", "deep", "tint"];

export function Timeline({ items, label }: {
  items: { when: string; said?: string; title: string; line?: ReactNode; tag?: string; tone?: Tone }[];
  /** what the timeline is of, for a screen reader */
  label?: string;
}) {
  const at = (w: string) => { const n = Date.parse(w); return Number.isFinite(n) ? n : null; };
  const sorted = items.map((x, i) => ({ x, i, n: at(x.when) }))
    .sort((a, b) => (a.n === null ? (b.n === null ? a.i - b.i : 1) : b.n === null ? -1 : b.n - a.n || a.i - b.i));
  return (
    <ol className="timeline" aria-label={label} data-k="timeline">
      {sorted.map(({ x, i }) => (
        <li key={`${x.when}-${i}`} className="tl-item">
          <time className="tl-when" dateTime={at(x.when) === null ? undefined : x.when}>{x.said || x.when}</time>
          <b className="tl-title">{x.title}</b>
          {x.line ? <span className="tl-line">{x.line}</span> : null}
          {x.tag ? <span className="tl-tag"><Tag tone={x.tone && TONES.includes(x.tone) ? x.tone : "grey"} small>{x.tag}</Tag></span> : null}
        </li>
      ))}
    </ol>
  );
}
