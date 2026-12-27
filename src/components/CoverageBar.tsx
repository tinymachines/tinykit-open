// A coverage bar: how much of a whole is settled and how much is provisional. From an app widget zoo by way of an
// app's dex pages: this year's tornadoes, rated and not yet rated. The hatched part is the provisional one and must
// never read as the solid, settled part; what is in neither is the bar's empty ground. The numbers are in the
// caption, so the bar never has to be measured by eye, and the figure's label says the whole. The styles are the
// kit's.
//
//   <CoverageBar label="2026 tornadoes" solid={rated} partial={n - rated} total={n} solidLabel="rated" partialLabel="no rating yet" />
const n = (v: number) => v.toLocaleString("en-US");

export function CoverageBar({ label, solid, partial, total, solidLabel, partialLabel, restLabel = "not yet in", className }: {
  /** what the whole is, bold at the caption's start */
  label: string;
  /** the settled count, drawn solid */
  solid: number;
  /** the provisional count, drawn hatched */
  partial: number;
  /** the whole; what is past solid and partial is the rest */
  total: number;
  solidLabel: string;
  partialLabel: string;
  /** what the rest is, when there is any */
  restLabel?: string;
  className?: string;
}) {
  const pct = (v: number) => `${total > 0 ? (100 * v) / total : 0}%`;
  const rest = Math.max(0, total - solid - partial);
  return (
    <figure className={className ? `cover ${className}` : "cover"}>
      <div className="cover-bar" role="img"
           aria-label={`${label}: ${n(solid)} ${solidLabel}, ${n(partial)} ${partialLabel}${rest ? `, ${n(rest)} ${restLabel}` : ""}, of ${n(total)}`}>
        <i className="s" style={{ width: pct(solid) }} />
        {partial > 0 && <i className="p" style={{ width: pct(partial) }} />}
      </div>
      <figcaption>
        <b>{label}</b>
        <span><i className="sw s" />{n(solid)} {solidLabel}</span>
        <span><i className="sw p" />{n(partial)} {partialLabel}</span>
        {rest > 0 && <span><i className="sw" />{n(rest)} {restLabel}</span>}
      </figcaption>
    </figure>
  );
}
