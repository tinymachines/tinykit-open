// The charts beyond a count a day, all in the theme's tokens and the validated series (blue, ochre, teal: --series1,
// --c2, --c3, every pair separable for colour blindness, 3:1 on the panels), the words in HTML at the kit's type
// sizes (never under 14px), each figure said whole by its label:
//   Legend   what each colour or line is (traffic wrote the same p.legend with an inline style seven times)
//   Lines one to three series over the same steps, a dashed one for a model or an ideal (an app's capsule
//            figures, an app's response curves, an app's pair chart)
//   HBars a value for each of a few named things, longest first
//   Parts one whole cut into its parts, with each part's count and share
//   BinBars a count a bin (5 min to 6 h) for one or two series side by side, with marks at moments
import { useRef, type ReactNode } from "react";
import { useCopy } from "../lib/copy";
import { kindFill, type Kind, type KindTone } from "../lib/kindtones";
import { alsoMarked, binMarkSpots, binMarkTags, binMid, useChartBox } from "../lib/marklabels";

const SERIES = ["var(--series1)", "var(--c2)", "var(--c3)"];
const fmtN = (v: number) => (Math.abs(v) >= 1000 ? v.toLocaleString("en-US", { maximumFractionDigits: 0 }) : String(Math.round(v * 100) / 100));

/** `items`: each with a series' colour by its place. `kinds`: kinds that several figures share, each in
 *  its own tone (lib/kindtones), before any items. */
export function Legend({ items = [], kinds = [] }: { items?: { label: ReactNode; series?: number; line?: boolean; dashed?: boolean; grey?: boolean }[]; kinds?: Kind[] }) {
  return (
    <p className="legend">
      {kinds.map((k) => <span key={k.id} data-kind={k.id}><i style={{ background: kindFill(k.tone) }} />{k.label}</span>)}
      {items.map((it, i) => (
        <span key={i}>
          <i className={it.line || it.dashed ? `l${it.dashed ? " dash" : ""}` : undefined} style={{ background: it.grey ? "var(--line)" : SERIES[(it.series ?? i) % 3], ...(it.dashed ? { background: "none", borderTop: `2px dashed ${SERIES[(it.series ?? i) % 3]}`, height: 0 } : {}) }} />
          {it.label}
        </span>
      ))}
    </p>
  );
}

/** the key to kinds alone, as a page file places it */
export function KindLegend({ kinds }: { kinds: Kind[] }) { return <Legend kinds={kinds} />; }

export interface Series { name: string; values: (number | null)[]; dashed?: boolean }

export function Lines({ series, steps, label, unit = "", min, max, fmt = fmtN, named = false }: {
  series: Series[];
  /** what each step is called ("Nov 2", "round 3"); the first, the middle and the last are shown under the plot */
  steps: string[];
  label: string;
  unit?: string;
  min?: number;
  max?: number;
  fmt?: (v: number) => string;
  /** each line named where it ends, pushed apart when they end close together, instead of a legend */
  named?: boolean;
}) {
  const W = 600, H = 200;
  const all = series.flatMap((s) => s.values.filter((v): v is number => v != null));
  const lo = min ?? Math.min(0, ...all), hi = max ?? Math.max(...all, lo + 1);
  const n = Math.max(2, steps.length);
  const x = (i: number) => (i / (n - 1)) * W, y = (v: number) => H - ((v - lo) / (hi - lo || 1)) * H;
  const path = (vs: (number | null)[]) => vs.map((v, i) => (v == null ? "" : `${i && vs[i - 1] != null ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`)).join("");
  const latest = series.map((s) => { const v = [...s.values].reverse().find((z) => z != null); return `${s.name} ${v == null ? "none" : `${fmt(v)}${unit ? ` ${unit}` : ""}`}`; }).join(", ");
  const ticks = [0, Math.floor((steps.length - 1) / 2), steps.length - 1].filter((v, i, a) => a.indexOf(v) === i && v >= 0);
  // where each line ends, as a share of the plot's height, pushed apart so no two names sit closer than 14%
  const ends = series.map((s2, i) => { const j = s2.values.map((v) => v != null).lastIndexOf(true); return { i, name: s2.name, v: j >= 0 ? (s2.values[j] as number) : null, at: j >= 0 ? (y(s2.values[j] as number) / H) * 100 : 50 }; })
    .sort((p, q) => p.at - q.at);
  for (let k = 1; k < ends.length; k++) if (ends[k].at - ends[k - 1].at < 14) ends[k].at = ends[k - 1].at + 14;
  return (
    <figure className={`chart lines${named ? " named" : ""}`} role="img" aria-label={`${label}, ${steps.length} steps; at the last: ${latest}`}>
      <div className="chart-plot">
        {named ? ends.map((e) => <span key={e.name} className="chart-end" style={{ top: `${Math.min(96, e.at)}%`, color: "var(--ink)" }}><i style={{ background: SERIES[e.i % 3] }} />{e.name}{e.v != null ? ` ${fmt(e.v)}${unit ? ` ${unit}` : ""}` : ""}</span>) : null}
        <span className="chart-y top">{fmt(hi)}{unit ? ` ${unit}` : ""}</span>
        <span className="chart-y bottom">{fmt(lo)}</span>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <line x1="0" x2={W} y1={H} y2={H} className="chart-axis" />
          {series.map((s, i) => <path key={s.name} d={path(s.values)} fill="none" stroke={SERIES[i % 3]} strokeWidth="2.5" strokeDasharray={s.dashed ? "6 5" : undefined} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />)}
        </svg>
      </div>
      <div className="chart-x">{ticks.map((t) => <span key={t} style={{ left: `${(t / (n - 1)) * 100}%` }}>{steps[t]}</span>)}</div>
      {series.length > 1 && !named ? <Legend items={series.map((s, i) => ({ label: s.name, series: i, line: true, dashed: s.dashed }))} /> : null}
    </figure>
  );
}

export function HBars({ rows, label, unit = "", max, fmt = fmtN }: { rows: { label: string; value: number; note?: string }[]; label: string; unit?: string; max?: number; fmt?: (v: number) => string }) {
  const top = max ?? Math.max(...rows.map((r) => r.value), 1);
  const sorted = [...rows].sort((a, b) => b.value - a.value);
  return (
    <figure className="chart hbars" role="img" aria-label={`${label}: ${sorted.map((r) => `${r.label} ${fmt(r.value)}${unit ? ` ${unit}` : ""}`).join(", ")}`}>
      <ul aria-hidden="true">
        {sorted.map((r) => (
          <li key={r.label}><span className="hb-k">{r.label}</span><span className="hb-bar"><i style={{ width: `${Math.max(0.5, (r.value / top) * 100)}%` }} /></span><span className="hb-v">{fmt(r.value)}{unit ? ` ${unit}` : ""}{r.note ? <small> {r.note}</small> : null}</span></li>
        ))}
      </ul>
    </figure>
  );
}

/** `tone` on a part: its kind's own, where the same kinds stand in several figures; `legend={false}` where one Legend
 * above says them all. */
export function Parts({ parts, label, rest, legend = true }: { parts: { label: string; n: number; tone?: KindTone }[]; label: string; rest?: { label: string; n: number }; legend?: boolean }) {
  const all = [...parts, ...(rest ? [rest] : [])];
  const whole = all.reduce((a, p) => a + p.n, 0) || 1;
  const pc = (n: number) => `${Math.round((100 * n) / whole)}%`;
  return (
    <figure className="chart parts" role="img" aria-label={`${label}: ${all.map((p) => `${p.label} ${p.n.toLocaleString("en-US")} (${pc(p.n)})`).join(", ")}`}>
      <div className="parts-bar" aria-hidden="true">
        {parts.map((p, i) => (p.n ? <i key={p.label} style={{ flexGrow: p.n, background: p.tone ? kindFill(p.tone) : SERIES[i % 3] }} title={`${p.label}: ${p.n}`} /> : null))}
        {rest?.n ? <i style={{ flexGrow: rest.n, background: "var(--line)" }} title={`${rest.label}: ${rest.n}`} /> : null}
      </div>
      {!legend ? null : <Legend kinds={parts.flatMap((p) => (p.tone ? [{ id: p.label, label: `${p.label} ${p.n.toLocaleString("en-US")} (${pc(p.n)})`, tone: p.tone }] : []))}
        items={[...parts.flatMap((p, i) => (p.tone ? [] : [{ label: `${p.label} ${p.n.toLocaleString("en-US")} (${pc(p.n)})`, series: i }])), ...(rest ? [{ label: `${rest.label} ${rest.n.toLocaleString("en-US")} (${pc(rest.n)})`, grey: true }] : [])]} />}
    </figure>
  );
}

// A mark's words are placed as StackBars' are (lib/marklabels): beside its own line, inside the chart, clear of the
// other labels and the other marks' lines; one with no room is said under the chart with its bin.
export function BinBars({ bins, names, marks = [], label, unit = "", fmt = fmtN }: {
  /** one bin each: what it is called ("14:05") and a value for each series (one or two) */
  bins: { t: string; v: number[] }[];
  names: string[];
  /** moments to mark: the bin they fall in and what they were */
  marks?: { at: number; label: string }[];
  label: string;
  unit?: string;
  fmt?: (v: number) => string;
}) {
  const t = useCopy();
  const plot = useRef<HTMLDivElement>(null);
  const box = useChartBox(plot);
  const markAt = marks.map((m) => binMid(m.at, bins.length));
  const spots = binMarkSpots(box, markAt, marks.map((m) => m.label));
  // a line with no words carries a letter, and the list under the chart names it by that
  const tags = binMarkTags(box, markAt, marks.map((m) => m.label), spots);
  const binOf = (m: { at: number }) => bins[m.at]?.t ?? "";
  const unwritten = box.w > 0 ? marks.map((m, i) => (spots[i] ? null : alsoMarked(tags[i], binOf(m), m.label))).filter((x): x is string => x != null) : [];
  const top = Math.max(1, ...bins.flatMap((b) => b.v));
  const totals = names.map((nm, i) => `${nm} ${fmt(bins.reduce((a, b) => a + (b.v[i] ?? 0), 0))}${unit ? ` ${unit}` : ""}`).join(", ");
  return (
    <figure className="chart binbars" role="img" aria-label={`${label}, ${bins.length} bins from ${bins[0]?.t ?? ""} to ${bins[bins.length - 1]?.t ?? ""}: ${totals}${marks.length ? `; marked: ${marks.map((m) => `${binOf(m)} ${m.label}`.trim()).join(", ")}` : ""}`}>
      <div className="chart-plot">
        <span className="chart-y top">{fmt(top)}{unit ? ` ${unit}` : ""}</span>
        <div ref={plot} className="bins" aria-hidden="true">
          {bins.map((b, i) => <div key={i} className="bin" title={`${b.t}: ${names.map((nm, j) => `${nm} ${fmt(b.v[j] ?? 0)}`).join(", ")}`}>{b.v.map((v, j) => <i key={j} style={{ height: `${(v / top) * 100}%`, background: SERIES[j % 3] }} />)}</div>)}
          {marks.map((m, i) => { const sp = spots[i]; return (
            <span key={`${m.at}${m.label}`} className="bin-mark" style={{ left: `${markAt[i]! * 100}%` }} title={`${bins[m.at]?.t ?? ""} ${m.label}`.trim()}>
              {sp ? <span className={sp.side} style={{ top: 2 + sp.row * 18 }}>{m.label}</span>
                : tags[i] ? <span className="tag" style={{ top: 2 + tags[i].row * 18, left: tags[i].x - markAt[i]! * box.w + 1, width: tags[i].w }}>{tags[i].name}</span> : null}</span>); })}
        </div>
      </div>
      <div className="chart-x"><span style={{ left: "0%" }}>{bins[0]?.t}</span><span style={{ left: "100%" }}>{bins[bins.length - 1]?.t}</span></div>
      <Legend items={[...names.map((nm, i) => ({ label: nm, series: i })), ...(marks.length ? [{ label: "a mark", line: true, grey: true }] : [])]} />
      {unwritten.length ? <p className="bins-also note">{t("kit.bars.also", { list: unwritten.join(", ") })}</p> : null}
    </figure>
  );
}
