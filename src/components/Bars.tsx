// A count a day as bars: the kit's .bars, one bar a day and no axis, since the headline above carries the number. A
// day with none is grey, not missing; a day with no reading at all (null) is a hairline. A bar may be of another
// kind. Hover says the day and its count; the figure's own label says the whole.
//
//   <Bars days={by_day.map((d) => ({ t: d.t, v: d.requests }))} label="Requests" />
import { useRef, useState } from "react";
import { useCopy } from "../lib/copy";
import { alsoMarked, binMarkSpots, binMarkTags, binMid, useChartBox } from "../lib/marklabels";

export interface Bar {
  /** the day (or step), shown on hover */
  t: string;
  /** the count; null when there was no reading */
  v: number | null;
  /** another kind of bar: "fc" for a forecast */
  cls?: string;
  /** the hover text, when not "t: v" */
  title?: string;
}

export function Bars({ days, label, said, max, height, className }: {
  days: Bar[];
  /** what is counted, for the figure's label: "Requests" reads "Requests a day, last 60 days: 1,234 in all". Not
   * needed when `said` gives the whole label */
  label?: string;
  /** the whole label, when the bars are not a count a day */
  said?: string;
  /** the tallest bar's value; the largest count when left out */
  max?: number;
  /** the figure's height in pixels (the kit's 64 when left out) */
  height?: number;
  className?: string;
}) {
  const vals = days.map((d) => d.v ?? 0);
  const top = Math.max(1, max ?? Math.max(...vals));
  const total = vals.reduce((a, b) => a + b, 0);
  const n = (v: number) => v.toLocaleString("en-US");
  return (
    <div className={`bars${className ? ` ${className}` : ""}`} role="img" style={height ? { height } : undefined}
         aria-label={said ?? `${label ?? ""} a day, last ${days.length} days: ${n(total)} in all`.trim()}>
      {days.map((d) => (
        <i key={d.t} className={[d.v ? "" : "none", d.cls ?? ""].filter(Boolean).join(" ") || undefined}
           style={{ height: `${d.v == null ? 2 : d.v ? Math.max(3, (100 * d.v) / top) : 4}%` }} title={d.title ?? `${d.t}: ${d.v == null ? "no reading" : n(d.v)}`} />
      ))}
    </div>
  );
}

// Counts a day split into kinds, stacked: the kit's .bars with each day's bar cut into up to three coloured parts,
// when `rest` names it, a grey last part for whatever the kinds leave, bottom up in the order given. The colours are
// the kit's validated series (blue, ochre, teal, then the context grey), the same in every app and fixed by position,
// never by size; a 2px gap of the panel between parts, a legend under the bars with each kind's total, and the day's
// whole split on hover, so colour is never the only signal. Only for kinds that add up: parts of one whole (bots,
// agents, the rest of the requests). Measures of another unit or scale take their own Bars. From an app's front page.
//
//   <StackBars label="Requests" series={["Bots", "Agents"]} rest="The rest"
//              days={by_day.map((d) => ({ t: d.t, v: [d.bots, d.agents, d.requests - d.bots - d.agents] }))} />
//
// v0.3.240: `marks`, a labelled line at a step (a treaty, a change of method); `step` names what a bar is ("year",
// "years") where it is not a day; four kinds with no `rest` (the fourth in the grey); and a bar's parts said on a
// press, not only on hover: a press or a tap picks the bar under it, the arrow keys (Home, End) move along the bars
// once the figure has the focus, and the line under the legend says the picked bar's whole and each part.
//
// The words of marks close together no longer write over each other or run past the chart's edge (lib/marklabels.ts):
// each stands beside its own line, down a row or to the line's left where it must; one with no room on any row is
// said in a line under the legend, and its line keeps its words as a tooltip. And never where another mark's line
// stands in it or between it and its own line.
export interface StackDay {
  /** the day (or step), shown on hover */
  t: string;
  /** one count for each series, in the series' order, then the rest's when `rest` names it; null for no reading */
  v: number[] | null;
}

const STACK_FILLS = ["var(--series1)", "var(--c2)", "var(--c3)"];
const REST_FILL = "var(--c0)";

export function StackBars({ days, series, rest, label, max, height, className, marks = [], step }: {
  days: StackDay[];
  /** each kind's name, bottom up: one to three, or four with no `rest` (the fourth in the grey) */
  series: string[];
  /** the name of the last part, whatever the kinds leave, drawn in the context grey: "The rest" */
  rest?: string;
  /** what the whole is, for the figure's label: "Requests" reads "Requests a day, last 7 days: 1,234 in all, ..." */
  label: string;
  /** the tallest bar's value; the largest day's whole when left out */
  max?: number;
  /** the figure's height in pixels (the kit's 64 when left out) */
  height?: number;
  className?: string;
  /** a labelled line at a step (its `t`) */
  marks?: { at: string; label: string }[];
  /** what one bar is, one and many ("year", "years"), where it is not a day */
  step?: [string, string];
}) {
  const t = useCopy();
  const [picked, setPicked] = useState<number | null>(null);
  const bars = useRef<HTMLDivElement>(null);
  // the chart's box and the face its words are set in, to give each mark's words their place
  const box = useChartBox(bars);
  const kinds = rest ? [...series.slice(0, 3), rest] : series.slice(0, 4);
  const fill = (i: number) => ((rest && i === kinds.length - 1) || i === 3 ? REST_FILL : STACK_FILLS[i]);
  const sum = (v: number[] | null) => (v ?? []).slice(0, kinds.length).reduce((a, b) => a + Math.max(0, b || 0), 0);
  const top = Math.max(1, max ?? Math.max(...days.map((d) => sum(d.v))));
  const totals = kinds.map((_, i) => days.reduce((a, d) => a + Math.max(0, d.v?.[i] || 0), 0));
  const all = totals.reduce((a, b) => a + b, 0);
  const n = (v: number) => v.toLocaleString("en-US");
  const where = (i: number) => `${binMid(i, days.length) * 100}%`;
  const shown = marks.filter((m) => days.some((d) => d.t === m.at));
  // each mark's words beside its own line, clear of the other marks' lines (lib/marklabels)
  const markAt = shown.map((m) => binMid(days.findIndex((d) => d.t === m.at), days.length));
  const spots = binMarkSpots(box, markAt, shown.map((m) => m.label));
  // a line with no words carries a letter, and the list under the chart names it by that
  const tags = binMarkTags(box, markAt, shown.map((m) => m.label), spots);
  const unwritten = box.w > 0 ? shown.map((m, i) => (spots[i] ? null : alsoMarked(tags[i], m.at, m.label))).filter((x): x is string => x != null) : [];
  const said = (step ? `${label} a ${step[0]}, ${days.length} ${step[1]}` : `${label} a day, last ${days.length} days`)
    + `: ${n(all)} in all, ${kinds.map((k, i) => `${k} ${n(totals[i])}`).join(", ")}${shown.length ? `; marked: ${shown.map((m) => `${m.at} ${m.label}`).join(", ")}` : ""}`;
  const split = (d: StackDay) => (d.v == null ? `${d.t}: ${t("kit.bars.noReading")}`
    : `${d.t}: ${t("kit.bars.inAll", { n: n(sum(d.v)) })} · ${kinds.map((k, i) => `${k} ${n(Math.max(0, d.v![i] || 0))}`).join(" · ")}`);
  const pickAt = (x: number) => {
    const r = bars.current?.getBoundingClientRect();
    if (!r || !days.length) return;
    setPicked(Math.max(0, Math.min(days.length - 1, Math.floor(((x - r.left) / r.width) * days.length))));
  };
  const key = (e: React.KeyboardEvent) => {
    const last = days.length - 1, at = picked ?? last;
    const to = e.key === "ArrowLeft" ? at - 1 : e.key === "ArrowRight" ? at + 1 : e.key === "Home" ? 0 : e.key === "End" ? last : e.key === "Escape" ? null : undefined;
    if (to === undefined) return;
    e.preventDefault();
    setPicked(to === null ? null : Math.max(0, Math.min(last, to)));
  };
  return (
    <figure className={`stack-bars${className ? ` ${className}` : ""}${shown.length ? " marked" : ""}`}>
      <div ref={bars} className="bars stack" role="img" aria-label={said} style={height ? { height } : undefined} tabIndex={0}
        onPointerDown={(e) => pickAt(e.clientX)} onKeyDown={key}>
        {days.map((d, i) => {
          const whole = sum(d.v);
          const on = picked === i ? " picked" : "";
          if (!whole) return <span key={d.t} className={(d.v == null ? "day gone" : "day none") + on} title={split(d)} />;
          return (
            <span key={d.t} className={`day${on}`} title={split(d)} style={{ height: `${Math.max(3, (100 * whole) / top)}%` }}>
              {kinds.map((k, j) => {
                const v = Math.max(0, d.v![j] || 0);
                return v ? <i key={k} style={{ flexGrow: v, background: fill(j) }} /> : null;
              })}
            </span>
          );
        })}
        {shown.map((m, i) => { const sp = spots[i]; return (
          <span key={`${m.at}${m.label}`} className="bin-mark" title={`${m.at} ${m.label}`} style={{ left: where(days.findIndex((d) => d.t === m.at)) }}>
            {sp ? <span className={sp.side} style={{ top: 2 + sp.row * 18 }}>{m.label}</span>
              : tags[i] ? <span className="tag" style={{ top: 2 + tags[i].row * 18, left: tags[i].x - markAt[i]! * box.w + 1, width: tags[i].w }}>{tags[i].name}</span> : null}</span>); })}
      </div>
      <figcaption className="legend">
        {kinds.map((k, i) => <span key={k}><i style={{ background: fill(i) }} />{k} <b>{n(totals[i])}</b></span>)}
      </figcaption>
      {unwritten.length ? <p className="stack-also note">{t("kit.bars.also", { list: unwritten.join(", ") })}</p> : null}
      <p className="stack-read" aria-live="polite">{picked != null && days[picked] ? split(days[picked]) : ""}</p>
    </figure>
  );
}
