// What was done, in the order it was done: one bar, a part for each piece of work, as wide as the time it took and in
// its kind's tone. A piece still running is striped, and said so. A press, or the arrow keys on the bar, picks a
// piece and says it under the bar: its kind, how many, how long.
//
// The kinds are given, not guessed: the same list under several bars makes a colour mean one thing in all of them, with
// one Legend (components/Charts) above them and `legend={false}` here.
//
//   <TimelineBar label="The last 7 days" kinds={KINDS} segments={[{ kind: "train", seconds: 9072, n: 6 }, ...]} />
import { useRef, useState } from "react";
import { lang, useCopy } from "../lib/copy";
import { kindFill, type Kind } from "../lib/kindtones";
import { Legend } from "./Charts";

export interface TimelineSegment {
  /** the id of its kind */
  kind: string;
  seconds: number;
  /** how many it stands for, where it is more than one piece of work */
  n?: number;
  running?: boolean;
  title?: string;
}

/** a length of time in the reader's language, in its two largest units: "2 hr 31 min" */
function long(seconds: number): string {
  const s = Math.round(Math.max(0, seconds)), units = [["day", 86400], ["hour", 3600], ["minute", 60], ["second", 1]] as const;
  const at = Math.max(0, units.findIndex(([, k]) => s >= k)), one = (n: number, unit: string) => new Intl.NumberFormat(lang(), { style: "unit", unit, unitDisplay: "short" }).format(n);
  if (s < 60) return one(s, "second");
  const [u, k] = units[at]!, [u2, k2] = units[at + 1]!, a = Math.floor(s / k), b = Math.floor((s - a * k) / k2);
  return b && u2 !== "second" ? `${one(a, u)} ${one(b, u2)}` : one(a, u);
}

export function TimelineBar({ segments, kinds, label, height = 14, legend = true }: {
  /** in the order they were done */
  segments: TimelineSegment[];
  kinds: Kind[];
  /** what the bar is of: "The last 7 days: 260 tasks, 65.3 hours" */
  label: string;
  /** the bar's height in pixels */
  height?: number;
  /** false where a Legend of the same kinds stands above */
  legend?: boolean;
}) {
  const t = useCopy(), bar = useRef<HTMLDivElement>(null), [picked, setPicked] = useState<number | null>(null);
  const segs = segments.filter((s) => s.seconds > 0), whole = segs.reduce((a, s) => a + s.seconds, 0);
  const kindOf = (id: string) => kinds.find((k) => k.id === id), nameOf = (id: string) => kindOf(id)?.label ?? id;
  const ids = [...new Set([...kinds.map((k) => k.id), ...segs.map((s) => s.kind)])].filter((id) => segs.some((s) => s.kind === id));
  const total = (id: string) => segs.reduce((a, s) => a + (s.kind === id ? s.seconds : 0), 0);
  const said = (s: TimelineSegment) => [`${nameOf(s.kind)}${s.n && s.n > 1 ? ` ×${s.n.toLocaleString(lang())}` : ""}`, long(s.seconds), s.running ? t("kit.timeline.running") : "", s.title ?? ""].filter(Boolean).join(" · ");
  const running = segs.filter((s) => s.running).map((s) => nameOf(s.kind));
  const pickAt = (x: number) => {
    const r = bar.current?.getBoundingClientRect();
    if (!r || !segs.length) return;
    let left = ((x - r.left) / r.width) * whole;
    const i = segs.findIndex((s) => (left -= s.seconds) <= 0);
    setPicked(i < 0 ? segs.length - 1 : i);
  };
  const key = (e: React.KeyboardEvent) => {
    const last = segs.length - 1, at = picked === null ? last + 1 : Math.min(picked, last + 1);
    const to = e.key === "ArrowLeft" ? at - 1 : e.key === "ArrowRight" ? at + 1 : e.key === "Home" ? 0 : e.key === "End" ? last : e.key === "Escape" ? null : undefined;
    if (to === undefined || last < 0) return;
    e.preventDefault();
    setPicked(to === null ? null : Math.max(0, Math.min(last, to)));
  };
  const now = picked === null ? undefined : segs[picked];
  return (
    <figure className="tc-timebar" data-k="timeline-bar" data-n={segs.length}>
      {/* the press is as tall as a finger, the bar as thin as it is drawn */}
      <div className="tc-timebar-hit" role="img" tabIndex={segs.length ? 0 : undefined} onPointerDown={(e) => pickAt(e.clientX)} onKeyDown={key}
        aria-label={`${label}${ids.length ? `: ${ids.map((id) => `${nameOf(id)} ${long(total(id))}`).join(", ")}` : ""}${running.length ? `; ${t("kit.timeline.running")}: ${running.join(", ")}` : ""}`}>
        <div ref={bar} className={`tc-timebar-bar${segs.length > 60 ? " many" : ""}`} style={{ height }}>
          {segs.map((s, i) => <i key={i} className={`${s.running ? "running" : ""}${picked === i ? " picked" : ""}` || undefined} title={said(s)} style={{ flexGrow: s.seconds, "--k": kindFill(kindOf(s.kind)?.tone) } as React.CSSProperties} />)}
        </div>
      </div>
      {legend && ids.length ? <Legend kinds={ids.map((id) => kindOf(id) ?? { id, label: id, tone: "grey" as const })} /> : null}
      <p className="tc-timebar-read" aria-live="polite">{now ? said(now) : ""}</p>
    </figure>
  );
}
