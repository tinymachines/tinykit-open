// A small line over a window of readings, drawn in SVG so it reads the theme's tokens itself. The value a perfect
// source would give (`ideal`) is a dashed rule, so the eye reads distance from it rather than the line's own wobble;
// the latest reading is a dot. From an app's components/Sparkline.tsx, where it sits under each of the instrument's
// quality figures. The box is the kit's .spark (base.css).
//
//   <Sparkline values={day.map((r) => r.entropy)} ideal={8} label="Entropy over the last day" min={7.9} max={8} />
export function Sparkline({ values, ideal, idealLabel = "ideal", label, min, max, className }: {
  values: number[];
  /** a dashed rule at this value */
  ideal?: number;
  /** what the rule is, for the label */
  idealLabel?: string;
  /** what the line is, for the figure's label */
  label: string;
  /** the scale's ends; the readings' own when left out */
  min?: number;
  max?: number;
  className?: string;
}) {
  const W = 240, H = 48, P = 3;
  const cls = `spark${className ? ` ${className}` : ""}`;
  if (values.length < 2) return <svg className={cls} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}: not enough readings`} />;
  const all = ideal === undefined ? values : [...values, ideal];
  const lo = min ?? Math.min(...all), hi = max ?? Math.max(...all);
  const span = hi - lo || 1;
  const x = (i: number) => P + (i / (values.length - 1)) * (W - 2 * P);
  const y = (v: number) => H - P - ((v - lo) / span) * (H - 2 * P);
  const d = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const last = values[values.length - 1];
  return (
    <svg className={cls} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}: ${values.length} readings, latest ${last}${ideal === undefined ? "" : `, ${idealLabel} ${ideal}`}`}>
      {ideal !== undefined ? <line x1={P} x2={W - P} y1={y(ideal)} y2={y(ideal)} stroke="var(--mute)" strokeWidth="1" strokeDasharray="3 4" /> : null}
      <path d={d} fill="none" stroke="var(--c1)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(values.length - 1)} cy={y(last)} r="3" fill="var(--c1)" stroke="var(--sheet)" strokeWidth="1.5" />
    </svg>
  );
}
