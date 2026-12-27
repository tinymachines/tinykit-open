// A plot with real axes: measured points against time as it was (uneven gaps kept, a missing reading a break in the
// line), tick marks and gridlines on round values, a second scale on the right when two units share the plot, marked
// moments, and the reading under a finger or the pointer: a line through the nearest moment and each series' value
// there, said in words too. The arrow keys step through the moments once the plot has the focus. Hundreds to
// thousands of points, drawn as SVG in the theme's chart series (blue, ochre, teal).
//
//   <Plot label="Typhoon Haiyan" x={{ kind: "time" }}
//         y={{ label: "Wind", unit: "kt" }} y2={{ label: "Pressure", unit: "hPa" }}
//         series={[{ name: "Wind", points: fixes.map((f) => ({ x: f.time, y: f.wind })) },
//                  { name: "Pressure", axis: "right", points: fixes.map((f) => ({ x: f.time, y: f.pres })) }]}
//         marks={[{ at: "2013-11-07T20:40Z", label: "Landfall" }]} />
//
// The scales are lib/plotscale.ts's. Each series' colour is its place among them (the kit's validated series), and its
// name is in the legend and the reading, so the colour is never the only sign.
//
// A scatter: series of kind "points" are dots placed by two numbers, on linear or log scales either way; a press (or
// the pointer) on one reads the nearest dot by both its numbers, says its record (the point's label) and calls
// onPick; the arrow keys step through the dots. `bands` shade a range of values and
// `refs` draw a reference line, each labelled.
//
//   <Plot label="Planets" x={{ kind: "log", label: "Period", unit: "days" }} y={{ kind: "log", label: "Radius", unit: "R⊕" }}
//         series={[{ name: "Planets", kind: "points", points: planets.map((p) => ({ x: p.period, y: p.radius, label: p.name, id: p.id })) }]}
//         bands={[{ from: 0.8, to: 1.25, label: "Earth-sized" }]} onPick={(p) => open(p.id)} />
//
// The words of marks close together no longer write over each other or run past the plot's edge (lib/marklabels.ts:
// each beside its own line, down a row or to the line's left where it must, and one with no room said in a line under
// the plot); a narrow plot keeps three time ticks or more, their labels thinned where they would meet; and a
// scatter's hint offers to open a record only when the page takes the press (onPick).
//
// v0.3.303 (the sums are lib/plotmore.ts):
//   - a point's band: { x, y, lo, hi } draws the point's own low and high as a bar with a cap at each end, the
//     scale opens to hold it, and a reading says it ("0.62 (0.55 to 0.70)"); in a scatter too;
//   - a series' own colour: colour: 0 to 3 is one of the kit's four whatever the series' place, so a thing is the
//     same colour on every chart; a fifth series is told from the first by its dash;
//   - a dashed line: dash: "dash" or "dot", shown in the legend and the reading too;
//   - words beside a scatter's dots: labels: true on a series writes each dot's label beside it, clear of the
//     other dots and words; one with no room is still read on a press;
//   - an axis of names: x={{ kind: "linear", ticks: [{ at: 1, label: "rank 8" }, ...] }} writes every name, none
//     thinned, slanted where they would meet;
//   - a point that is a link: href on a point. A press on its dot goes there, and the reading under the plot offers
//     it by name as a link of 44 px, which is the keyboard's way and a finger's sure one. The dot itself is no link
//     element: points stand 30 px apart, and the kit's link rule (docs/buttons.md) holds every link to a press of 44.
import { useEffect, useMemo, useRef, useState } from "react";
import { lang, useCopy } from "../lib/copy";
import { alsoMarked, placeLabels, placeTags, textWidth } from "../lib/marklabels";
import { labelEvery, linearTicks, logTicks, ms, niceRange, place, timeTicks, type ScaleKind, type Tick, slopeLine } from "../lib/plotscale";
import { DASHES, bandPath, colourAt, dotLabels, namesAxis, withBand, type Dash } from "../lib/plotmore";
import { navigate, onLink, routing } from "../lib/router";

export interface PlotPoint { x: number | string | Date; y: number | null; /** a dot's record, said on a press */ label?: string; id?: string;
  /** the point's own band: its low and its high, drawn as a bar with caps and said in a reading */ lo?: number; hi?: number;
  /** where a press on the point goes: its dot is a link */ href?: string }
export interface PlotSeries { name: string; points: PlotPoint[]; axis?: "left" | "right"; kind?: "line" | "points";
  /** one of the kit's four colours by its number (0 to 3; a number past them comes round), whatever the series'
   * place; its place without one */ colour?: number;
  /** a dashed or a dotted line */ dash?: Dash;
  /** write each dot's label beside it, where there is room (a series of kind "points") */ labels?: boolean }
export interface PlotAxis { kind?: ScaleKind; label?: string; unit?: string; min?: number; max?: number; fmt?: (v: number) => string;
  /** an axis of names (the across axis): these ticks and no others, every one written */ ticks?: { at: number; label: string }[] }

const FILLS = ["var(--series1)", "var(--c2)", "var(--c3)", "var(--deep)"];
const M = { l: 56, r: 56, t: 14, b: 34 };
/** how near a press must be to a dot that is a link to go there, in px */
const NEAR = 14;
/** to an address a point names: inside the app where it is the app's own path, else as any link goes */
const go = (href: string) => { if (routing.spa && href.startsWith("/") && !href.startsWith("//")) navigate(href); else location.assign(href); };

export function Plot({ label, series, x: xa = { kind: "time" }, y: ya = {}, y2, marks = [], bands = [], refs = [], onPick, height = 280, className }: {
  label: string;
  series: PlotSeries[];
  /** the across axis: time (the default), linear or log */
  x?: PlotAxis;
  /** the left scale, and the right one for series with axis "right" */
  y?: PlotAxis;
  y2?: PlotAxis;
  /** marked moments (or values across): a labelled line */
  marks?: { at: number | string | Date; label: string }[];
  /** a range of values shaded across the plot (on the left scale, or the right one), labelled */
  bands?: { from: number; to: number; label: string; axis?: "left" | "right" }[];
  /** a reference line at a value (y, or x with `across`), labelled; with `slope`, one that is not level: `at` is
   * y where x is 0, and it rises by `slope` for each 1 across, so { at: 0, slope: 1 } is where y equals x */
  refs?: { at: number; label: string; across?: boolean; axis?: "left" | "right"; slope?: number }[];
  /** a dot pressed in a scatter: its point and its series */
  onPick?: (p: PlotPoint, series: PlotSeries) => void;
  height?: number;
  className?: string;
}) {
  const t = useCopy();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  const [dot, setDot] = useState<{ s: number; i: number } | null>(null);
  // the face the labels are set in, to measure them (lib/marklabels textWidth), and again once the web font is here
  const [face, setFace] = useState({ fam: "sans-serif", n: 0 });
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.round(el.clientWidth))); ro.observe(el); setW(Math.round(el.clientWidth));
    const fam = getComputedStyle(el).getPropertyValue("--sans").trim() || getComputedStyle(el).fontFamily || "sans-serif";
    setFace((f) => ({ fam, n: f.n }));
    let alive = true;
    void document.fonts?.ready.then(() => { if (alive) setFace((f) => ({ fam: f.fam, n: f.n + 1 })); }).catch(() => undefined);
    return () => { alive = false; ro.disconnect(); };
  }, []);
  const xk: ScaleKind = xa.kind ?? "time";
  const data = useMemo(() => series.map((s) => s.points.map((p) => ({ x: xk === "time" ? ms(p.x) : Number(p.x), y: p.y, p })).filter((p) => Number.isFinite(p.x)).sort((a, b) => a.x - b.x)), [series, xk]);
  const scatter = series.length > 0 && series.every((s) => s.kind === "points");
  // the scales' ends: the data's, opened to round values (a log scale's to whole decades)
  const ends = (vals: number[], a: PlotAxis | undefined, kind: ScaleKind): [number, number] => {
    const v = vals.filter((n) => Number.isFinite(n) && (kind !== "log" || n > 0));
    let lo = a?.min ?? Math.min(...v), hi = a?.max ?? Math.max(...v);
    if (!v.length) { lo = kind === "log" ? 1 : 0; hi = kind === "log" ? 10 : 1; }
    if (kind === "log") return [a?.min ?? 10 ** Math.floor(Math.log10(lo)), a?.max ?? 10 ** Math.ceil(Math.log10(hi))];
    if (kind === "time") return lo === hi ? [lo - 3_600_000, hi + 3_600_000] : [lo, hi];
    const [nl, nh] = niceRange(lo, hi);
    return [a?.min ?? nl, a?.max ?? nh];
  };
  const xs = data.flat().map((p) => p.x);
  const [x0, x1] = ends(xs, xa, xk);
  // a point's band is part of what the scale must hold
  const side = (r: boolean) => data.flatMap((d, i) => ((series[i]!.axis === "right") === r ? d.flatMap((p) => [p.y ?? NaN, p.p.lo ?? NaN, p.p.hi ?? NaN]) : []));
  const yk = ya.kind ?? "linear", y2k = y2?.kind ?? "linear";
  const [yl0, yl1] = ends(side(false), ya, yk);
  const hasRight = series.some((s) => s.axis === "right");
  const [yr0, yr1] = hasRight ? ends(side(true), y2, y2k) : [0, 1];
  // an axis of names: every name written; where they would meet, slanted, with room under the axis for it
  const W = Math.max(200, w), H = height, pw = W - M.l - (hasRight ? M.r : 16);
  const X = (v: number) => M.l + place(xk, v, x0, x1) * pw;
  // an empty list of names is no axis of names: a page file's chart whose data has none keeps its numbers
  const named = xa.ticks?.length ? xa.ticks : null;
  const names = named ? namesAxis(named.map((k) => X(k.at)), named.map((k) => textWidth(k.label, `12px ${face.fam}`))) : null;
  // the across axis's name under its ticks, when it has one
  const mb = M.b + (xa.label ? 16 : 0) + (names?.room ?? 0);
  const ph = H - M.t - mb;
  const Y = (v: number, right: boolean) => M.t + (1 - place(right ? y2k : yk, v, right ? yr0 : yl0, right ? yr1 : yl1)) * ph;
  const tick = (kind: ScaleKind, lo: number, hi: number, n: number, a?: PlotAxis): Tick[] =>
    kind === "time" ? timeTicks(lo, hi, n, lang()) : kind === "log" ? logTicks(lo, hi, a?.fmt) : linearTicks(lo, hi, n, a?.fmt);
  const xt = named ? named.map((k): Tick => ({ v: k.at, label: k.label, major: true })) : tick(xk, x0, x1, Math.max(2, Math.round(pw / 110)), xa);
  const ylt = tick(yk, yl0, yl1, Math.max(2, Math.round(ph / 50)), ya);
  const yrt = hasRight ? tick(y2k, yr0, yr1, Math.max(2, Math.round(ph / 50)), y2) : [];
  // the ticks across that are written: every one where they stand clear, every second or third where they would meet,
  // never fewer than three
  const xLabelled = xt.filter((k) => k.label);
  const xEvery = xLabelled.length > 1 ? labelEvery(xLabelled.length, (X(xLabelled.at(-1)!.v) - X(xLabelled[0]!.v)) / (xLabelled.length - 1), Math.max(...xLabelled.map((k) => textWidth(k.label, `12px ${face.fam}`)))) : 1;
  const xWritten = new Set(xLabelled.filter((_, i) => names !== null || i % xEvery === 0).map((k) => k.v));
  // a label is centred on its tick, and moved in where that would put its end outside the picture (on a log axis
  // across, "1,000,000" at the plot's right edge ran 8px past it)
  const xLabelAt = (k: Tick) => { const half = textWidth(k.label, `12px ${face.fam}`) / 2 + 2; return Math.min(W - half, Math.max(half, X(k.v))); };
  // the moments a reading can stand on: every x any series has, in order
  const moments = useMemo(() => [...new Set(data.flat().map((p) => p.x))].sort((a, b) => a - b), [data]);
  const near = (px: number) => {
    if (!moments.length) return null;
    let best = moments[0]!, bd = Infinity;
    for (const m of moments) { const d = Math.abs(X(m) - px); if (d < bd) { bd = d; best = m; } }
    return best;
  };
  const fmtX = (v: number) => (xk === "time" ? new Intl.DateTimeFormat(lang(), { timeZone: "UTC", year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(v) + " UTC" : (xa.fmt ? xa.fmt(v) : v.toLocaleString(lang())));
  // each series' colour: its own number among the kit's four, else its place
  const fillOf = (i: number) => FILLS[colourAt(series[i]?.colour, i, FILLS.length)]!;
  // the legend's and the reading's mark for a series: a square of its colour, or a short dashed line of it
  const swatch = (i: number) => (series[i]?.dash ? <i className={`dashed ${series[i]!.dash}`} style={{ color: fillOf(i) }} /> : <i style={{ background: fillOf(i) }} />);
  const fmtY = (v: number, i: number) => { const a = series[i]!.axis === "right" ? y2 : ya; return `${a?.fmt ? a.fmt(v) : v.toLocaleString(lang(), { maximumFractionDigits: 2 })}${a?.unit ? ` ${a.unit}` : ""}`; };
  // the marks inside the plot, and where each one's words go: beside its line, clear of the others and of the edges
  const inMarks = marks.map((m) => ({ m, mx: X(xk === "time" ? ms(m.at) : Number(m.at)) })).filter((q) => Number.isFinite(q.mx) && q.mx >= M.l && q.mx <= M.l + pw);
  const markW = inMarks.map((q) => Math.ceil(textWidth(q.m.label, `600 12px ${face.fam}`)) + 3);
  // A label is not written on a series' own drawing ("Landfall, Louisiana" lay on the wind curve at 1280px). A row's
  // words stand from 11px above their baseline to 3px under it; a curve or a dot that comes within 2px of that,
  // anywhere along the label, has the place.
  const onCurve = (row: number, from: number, to: number) => {
    const top = M.t + 12 + row * 15 - 11 - 2, bot = M.t + 12 + row * 15 + 3 + 2, a = from - 2, b = to + 2;
    return data.some((d, si) => {
      const right = series[si]!.axis === "right", pts = d.filter((q) => q.y != null).map((q) => [X(q.x), Y(q.y!, right)] as const);
      if (series[si]!.kind === "points") return pts.some(([x, y]) => x > a - 4 && x < b + 4 && y > top - 4 && y < bot + 4);
      return pts.some(([x, y], i) => {
        if (x >= a && x <= b && y >= top && y <= bot) return true;
        const nx = pts[i + 1]; if (!nx) return false;
        const [x2, y2] = nx, l = Math.max(a, Math.min(x, x2)), r = Math.min(b, Math.max(x, x2));
        if (l > r || x2 === x) return false;
        const at = (v: number) => y + ((y2 - y) * (v - x)) / (x2 - x), ya = at(l), yb = at(r);
        return Math.min(ya, yb) <= bot && Math.max(ya, yb) >= top;
      });
    });
  };
  const markRows = Math.max(1, Math.floor((ph - 8) / 15));
  // any row down the plot (the first four): where a curve has the top rows, there is room under it
  const spots = placeLabels(inMarks.map((q, i) => ({ x: q.mx, w: markW[i]! })), M.l, M.l + pw, markRows, 5, 2, onCurve);
  // a line with no words carries a letter, and the list under the plot names it by that
  const tagW = Math.ceil(textWidth("M", `600 12px ${face.fam}`)) + 3;
  const tags = placeTags(inMarks.map((q) => q.mx), spots, markW, tagW, M.l, M.l + pw, markRows);
  // a mark whose words have no place is said under the plot, with its time (or its value across) before its words, as
  // StackBars says the year
  const when = (m: { at: number | string | Date }) => `${fmtX(xk === "time" ? ms(m.at) : Number(m.at))}${xk !== "time" && xa.unit ? ` ${xa.unit}` : ""}`;
  const unwritten = inMarks.map((q, i) => (spots[i] ? null : alsoMarked(tags[i], when(q.m), q.m.label))).filter((x): x is string => x != null);
  const reading = at == null ? null : series.map((s, i) => {
    const p = data[i]!.find((q) => q.x === at);
    // a point with a band says it, and one that is a link offers it
    const v = p && p.y != null ? withBand(fmtY(p.y, i), p.p.lo === undefined ? null : fmtY(p.p.lo, i), p.p.hi === undefined ? null : fmtY(p.p.hi, i), t("kit.plot.band")) : t("kit.plot.none");
    return { name: s.name, v, i, href: p?.p.href, what: p?.p.label ?? s.name };
  });
  // words beside a scatter's dots: each clear of the dots and of the words before it, inside the plot
  const written = useMemo(() => {
    const dots = series.flatMap((s, si) => (s.kind === "points" && s.labels ? data[si]!.filter((q) => q.y != null && q.p.label).map((q) => ({ si, q })) : []));
    if (!dots.length || w === 0) return [];
    const spots = dotLabels(dots.map(({ si, q }) => ({ x: X(q.x), y: Y(q.y!, series[si]!.axis === "right"), w: Math.ceil(textWidth(q.p.label!, `12px ${face.fam}`)) })), { x: M.l, y: M.t, w: pw, h: ph });
    return dots.map((d, i) => ({ ...d, at: spots[i] })).filter((d): d is typeof d & { at: { x: number; y: number } } => d.at != null);
    // X and Y are made from these
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [series, data, w, face, pw, ph, x0, x1, yl0, yl1, yr0, yr1]);
  const path = (d: { x: number; y: number | null }[], right: boolean) => {
    let s = "", pen = false;
    for (const p of d) {
      const yy = p.y == null ? NaN : Y(p.y, right);
      if (!Number.isFinite(yy)) { pen = false; continue; }
      s += `${pen ? "L" : "M"}${X(p.x).toFixed(1)} ${yy.toFixed(1)}`; pen = true;
    }
    return s;
  };
  // the nearest dot by both its numbers, for a scatter
  const nearDot = (px: number, py: number) => {
    let best: { s: number; i: number } | null = null, bd = 28;
    data.forEach((d, si) => d.forEach((q, i) => { if (q.y == null) return; const dd = Math.hypot(X(q.x) - px, Y(q.y, series[si]!.axis === "right") - py); if (dd < bd) { bd = dd; best = { s: si, i }; } }));
    return best as { s: number; i: number } | null;
  };
  const pickDot = (d: { s: number; i: number } | null) => { setDot(d); if (d) onPick?.(data[d.s]![d.i]!.p, series[d.s]!); };
  // a press on a dot that is a link goes where it says: the nearest such dot, when the press is on it
  const press = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const r = e.currentTarget.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W, py = ((e.clientY - r.top) / r.height) * H;
    let best: string | null = null, bd = NEAR;
    data.forEach((d, si) => d.forEach((q) => { if (q.y == null || !q.p.href) return; const dd = Math.hypot(X(q.x) - px, Y(q.y, series[si]!.axis === "right") - py); if (dd <= bd) { bd = dd; best = q.p.href; } }));
    if (best) { e.preventDefault(); go(best); }
  };
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W, py = ((e.clientY - r.top) / r.height) * H;
    if (scatter) { const d = nearDot(px, py); if (e.type === "pointerdown") pickDot(d); else setDot(d); return; }
    setAt(near(px));
  };
  const key = (e: React.KeyboardEvent) => {
    if (scatter) {
      // every dot in turn, by its place across
      const all = data.flatMap((d, si) => d.map((q, i) => ({ s: si, i, x: q.x }))).filter((q) => data[q.s]![q.i]!.y != null).sort((a, b) => a.x - b.x);
      if (!all.length) return;
      const k = dot ? all.findIndex((q) => q.s === dot.s && q.i === dot.i) : -1, last = all.length - 1;
      const to = e.key === "ArrowRight" ? Math.min(last, k + 1) : e.key === "ArrowLeft" ? Math.max(0, k < 0 ? last : k - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : e.key === "Escape" ? -1 : e.key === "Enter" ? k : null;
      if (to == null) return;
      e.preventDefault();
      if (to < 0) { setDot(null); return; }
      const d = { s: all[to]!.s, i: all[to]!.i };
      if (e.key === "Enter") { pickDot(d); const href = data[d.s]![d.i]!.p.href; if (href) go(href); } else setDot(d);
      return;
    }
    if (!moments.length) return;
    const i = at == null ? -1 : moments.indexOf(at), last = moments.length - 1;
    const to = e.key === "ArrowRight" ? Math.min(last, i + 1) : e.key === "ArrowLeft" ? Math.max(0, i < 0 ? last : i - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : e.key === "Escape" ? -1 : null;
    if (to == null) return;
    e.preventDefault(); setAt(to < 0 ? null : moments[to]!);
  };
  const said = `${label}: ${series.map((s, i) => `${s.name}, ${data[i]!.filter((q) => q.y != null).length} ${t("kit.plot.points")}`).join("; ")}, ${fmtX(x0)} – ${fmtX(x1)}${marks.length ? `; ${t("kit.plot.marked")}: ${marks.map((m) => `${when(m)} ${m.label}`).join(", ")}` : ""}`;
  return (
    <figure className={`plot${className ? ` ${className}` : ""}`} data-k="plot">
      <div ref={box} className="plot-box">
        {w > 0 ? (
          <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={said} tabIndex={0}
            onPointerMove={move} onPointerDown={move} onClick={press} onPointerLeave={(e) => { if (e.pointerType === "mouse") setAt(null); }} onKeyDown={key} onBlur={() => setAt(null)}>
            <g className="grid">
              {ylt.map((k) => <line key={`y${k.v}`} x1={M.l} x2={M.l + pw} y1={Y(k.v, false)} y2={Y(k.v, false)} className={k.major ? "" : "minor"} />)}
              {xt.map((k) => <line key={`x${k.v}`} y1={M.t} y2={M.t + ph} x1={X(k.v)} x2={X(k.v)} className={k.major ? "" : "minor"} />)}
            </g>
            <g className="axis">
              <line x1={M.l} x2={M.l + pw} y1={M.t + ph} y2={M.t + ph} />
              <line x1={M.l} x2={M.l} y1={M.t} y2={M.t + ph} />
              {xt.map((k) => !xWritten.has(k.v) ? null : names?.slant
                ? <text key={`xt${k.v}`} className="xt slant" x={X(k.v)} y={M.t + ph + 14} textAnchor="end" transform={`rotate(${-names.angle} ${X(k.v)} ${M.t + ph + 14})`}>{k.label}</text>
                : <text key={`xt${k.v}`} className="xt" x={xLabelAt(k)} y={M.t + ph + 18} textAnchor="middle">{k.label}</text>)}
              {xa.label ? <text className="name" x={M.l + pw / 2} y={H - 4} textAnchor="middle">{xa.label}{xa.unit ? ` (${xa.unit})` : ""}</text> : null}
              {ylt.map((k) => k.label ? <text key={`yt${k.v}`} x={M.l - 6} y={Y(k.v, false) + 4} textAnchor="end">{k.label}</text> : null)}
              {hasRight ? <line x1={M.l + pw} x2={M.l + pw} y1={M.t} y2={M.t + ph} /> : null}
              {yrt.map((k) => k.label ? <text key={`yr${k.v}`} x={M.l + pw + 6} y={Y(k.v, true) + 4} textAnchor="start">{k.label}</text> : null)}
              {ya.label ? <text className="name" x={12} y={M.t + ph / 2} transform={`rotate(-90 12 ${M.t + ph / 2})`} textAnchor="middle">{ya.label}{ya.unit ? ` (${ya.unit})` : ""}</text> : null}
              {hasRight && y2?.label ? <text className="name" x={W - 10} y={M.t + ph / 2} transform={`rotate(90 ${W - 10} ${M.t + ph / 2})`} textAnchor="middle">{y2.label}{y2.unit ? ` (${y2.unit})` : ""}</text> : null}
            </g>
            <g className="bands">
              {bands.map((b) => { const r = b.axis === "right", a = Y(b.to, r), z = Y(b.from, r); if (!Number.isFinite(a) || !Number.isFinite(z)) return null;
                const top = Math.max(M.t, Math.min(a, z)), bot = Math.min(M.t + ph, Math.max(a, z)); return bot > top ? (
                <g key={b.label}><rect x={M.l} width={pw} y={top} height={bot - top} /><text x={M.l + 6} y={top + 14}>{b.label}</text></g>) : null; })}
            </g>
            <g className="refs">
              {refs.map((r) => { if (r.slope && !r.across) {
                // clipped to the plot; its words at the last place along it where they fit, on the side it leaves free
                if (xk === "time" || named) return null;
                const right = r.axis === "right", pts = slopeLine(r.at, r.slope, xk, right ? y2k : yk, x0, x1).map(([x, y]) => [X(x), Y(y, right)] as const).filter(([, y]) => Number.isFinite(y));
                const along = pts.slice(1).flatMap(([bx, by], i) => { const [ax, ay] = pts[i]!; return Array.from({ length: 20 }, (_, k) => [ax + ((bx - ax) * (k + 1)) / 20, ay + ((by - ay) * (k + 1)) / 20] as const); });
                const end = along.filter(([, y]) => y >= M.t + 14 && y <= M.t + ph - 16).at(-1), up = pts.length > 1 && pts.at(-1)![1] <= pts[0]![1];
                return pts.length > 1 && end ? <g key={r.label} className="slope"><svg x={M.l} y={M.t} width={pw} height={ph} overflow="hidden"><polyline points={pts.map(([x, y]) => `${(x - M.l).toFixed(1)},${(y - M.t).toFixed(1)}`).join(" ")} /></svg>
                  <text x={end[0] - 4} y={up ? end[1] - 5 : end[1] + 14} textAnchor="end">{r.label}</text></g> : null; }
                const v = r.across ? X(r.at) : Y(r.at, r.axis === "right"); if (!Number.isFinite(v)) return null;
                return r.across
                  ? (v >= M.l && v <= M.l + pw ? <g key={r.label}><line x1={v} x2={v} y1={M.t} y2={M.t + ph} /><text x={v + 4} y={M.t + ph - 6}>{r.label}</text></g> : null)
                  : (v >= M.t && v <= M.t + ph ? <g key={r.label}><line x1={M.l} x2={M.l + pw} y1={v} y2={v} /><text x={M.l + pw - 4} y={v - 5} textAnchor="end">{r.label}</text></g> : null); })}
            </g>
            <g className="marks">
              {inMarks.map(({ m, mx }, i) => { const sp = spots[i]; return (
                <g key={`${m.label}${mx}`}><line x1={mx} x2={mx} y1={M.t} y2={M.t + ph}><title>{m.label}</title></line>
                  {sp ? <text x={sp.side === "right" ? sp.x : sp.x + markW[i]!} y={M.t + 12 + sp.row * 15} textAnchor={sp.side === "right" ? "start" : "end"}>{m.label}</text>
                    : tags[i] ? <text className="tag" x={tags[i].x + tagW / 2} y={M.t + 12 + tags[i].row * 15} textAnchor="middle">{tags[i].name}</text> : null}</g>); })}
            </g>
            {series.map((s, i) => {
              const right = s.axis === "right", fill = fillOf(i), r = s.kind === "points" ? 3.5 : 2.5;
              return (
                <g key={s.name} className={`series s${i}`} style={{ color: fill }} data-series={s.name}>
                  {s.kind === "points" ? null : <path className="curve" d={path(data[i]!, right)} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeDasharray={s.dash ? DASHES[s.dash] : undefined} />}
                  {/* each point's own band: a bar with a cap at each end */}
                  {data[i]!.map((p) => { const d = p.p.lo === undefined || p.p.hi === undefined ? null : bandPath(X(p.x), Y(p.p.lo, right), Y(p.p.hi, right)); return d ? <path key={`e${p.x}`} className="err" d={d} fill="none" stroke="currentColor" strokeWidth={1.5} /> : null; })}
                  {/* a point that is a link is marked (a press on it goes there: `press`, above), and is always drawn */}
                  {data[i]!.map((p) => p.y == null || !(s.kind === "points" || data[i]!.length <= 120 || p.p.href) ? null
                    : <circle key={p.x} cx={X(p.x)} cy={Y(p.y, right)} r={r} fill="currentColor" className={p.p.href ? "linked" : undefined} data-href={p.p.href} />)}
                </g>
              );
            })}
            {written.length ? <g className="dot-labels">{written.map(({ si, q, at: spot }) => <text key={`${si}:${q.x}:${q.p.label}`} x={spot.x} y={spot.y}>{q.p.label}</text>)}</g> : null}
            {dot && data[dot.s]?.[dot.i]?.y != null ? (
              <g className="reading"><circle cx={X(data[dot.s]![dot.i]!.x)} cy={Y(data[dot.s]![dot.i]!.y!, series[dot.s]!.axis === "right")} r={7} style={{ color: fillOf(dot.s) }} /></g>
            ) : null}
            {at != null ? (
              <g className="reading">
                <line x1={X(at)} x2={X(at)} y1={M.t} y2={M.t + ph} />
                {series.map((s, i) => { const p = data[i]!.find((q) => q.x === at); return p && p.y != null ? <circle key={s.name} cx={X(at)} cy={Y(p.y, s.axis === "right")} r={5} style={{ color: fillOf(i) }} /> : null; })}
              </g>
            ) : null}
          </svg>
        ) : null}
      </div>
      <figcaption className="plot-legend">
        {series.map((s, i) => <span key={s.name} data-series={s.name}>{swatch(i)}{s.name}{s.axis === "right" ? ` (${t("kit.plot.right")})` : ""}</span>)}
      </figcaption>
      <p className="plot-read" aria-live="polite">{scatter && dot && data[dot.s]?.[dot.i] ? (() => { const q = data[dot.s]![dot.i]!; return <><b>{q.p.label ?? series[dot.s]!.name}</b><span>{xa.label ? `${xa.label}: ` : ""}{fmtX(q.x)}{xa.unit ? ` ${xa.unit}` : ""}</span><span>{ya.label ? `${ya.label}: ` : ""}{withBand(fmtY(q.y!, dot.s), q.p.lo === undefined ? null : fmtY(q.p.lo, dot.s), q.p.hi === undefined ? null : fmtY(q.p.hi, dot.s), t("kit.plot.band"))}</span>{q.p.href ? <a className="plot-open" href={q.p.href} onClick={onLink}>{t("kit.plot.open", { what: q.p.label ?? series[dot.s]!.name })}</a> : null}</>; })()
        : scatter ? t(onPick ? "kit.plot.hintDots" : "kit.plot.hintDotsRead") : reading ? <><b>{fmtX(at!)}</b>{reading.map((r) => <span key={r.name}>{swatch(r.i)}{r.name}: {r.v}{r.href ? <> <a className="plot-open" href={r.href} onClick={onLink}>{t("kit.plot.open", { what: r.what })}</a></> : null}</span>)}</> : t("kit.plot.hint")}</p>
      {unwritten.length ? <p className="plot-also note">{t("kit.plot.also", { list: unwritten.join("; ") })}</p> : null}
    </figure>
  );
}
