// A status plate over a full-screen view. Modelled on ReadPanel: a small key line, a head sentence in bold, a meter
// with a mark on it and its reading beside it, and a foot line. General: a recording, a timelapse, a sync or a
// download over a view use the same four rows. Taps go through it to the view under it. It is a named group a screen
// reader reads on demand; what changes every second (a countdown, the bar) is never live. Events only are spoken,
// politely, from a line of its own beside the plate (`spoken`). The page places it (position: fixed, its corner);
// `data` puts data-* on it.
//   <HudPlate label="Timelapse" state="waiting" kicker="Timelapse" head="Frame 12 of 60" foot="Next in 4 s"
//     meter={{ value: 12, max: 60, mark: 30, label: "Frames", text: "12 / 60" }} spoken={lastEvent} />
export interface HudPlateProps {
  id?: string;
  className?: string;
  /** the group's name for a screen reader: "Autocapture" */
  label: string;
  /** data-state: what the plate is waiting on, for the page's CSS and a check */
  state: string;
  /** the small key line above the head; left out, the plate is three rows */
  kicker?: string;
  head: string;
  foot: string;
  /** `value` of `max`, a mark at `mark`; `label` names the bar, `text` is its reading in words */
  meter?: { value: number; max: number; mark?: number; label: string; text: string };
  /** said politely when it changes: events only, never a countdown */
  spoken?: string;
  data?: Record<string, string | number>;
}

const share = (v: number, max: number) => `${Math.max(0, Math.min(100, max > 0 ? (v / max) * 100 : 0)).toFixed(1)}%`;

export function HudPlate({ id, className, label, state, kicker, head, foot, meter, spoken, data }: HudPlateProps) {
  const more = Object.fromEntries(Object.entries(data ?? {}).map(([k, v]) => [`data-${k}`, String(v)]));
  return (
    <>
      <div id={id} className={`tc-hud plate${className ? ` ${className}` : ""}`} role="group" aria-label={label} data-k="hud-plate" data-state={state} {...more}>
        {kicker && <span className="tc-hud-k">{kicker}</span>}
        <b className="tc-hud-head">{head}</b>
        {meter && (
          <span className="tc-hud-bar" role="meter" aria-label={meter.label} aria-valuemin={0} aria-valuemax={meter.max} aria-valuenow={Math.max(0, Math.min(meter.max, meter.value))} aria-valuetext={meter.text}>
            <span className="tc-hud-track">
              <i className="tc-hud-fill" style={{ width: share(meter.value, meter.max) }} />
              {meter.mark !== undefined && <i className="tc-hud-mark" style={{ left: share(meter.mark, meter.max) }} />}
            </span>
            <span className="tc-hud-text">{meter.text}</span>
          </span>
        )}
        <span className="tc-hud-foot">{foot}</span>
      </div>
      {spoken !== undefined && <p className="sr-only" aria-live="polite" data-k="hud-said">{spoken}</p>}
    </>
  );
}
