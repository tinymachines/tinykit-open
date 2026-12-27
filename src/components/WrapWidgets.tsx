// The kit's own widget for each role a wrap may fill (lib/wrap): what a page gets where no wrap is laid on, or where
// the wrap leaves a role to the kit. The dial is the kit's <tc-dial>, 0 to 10, reporting 0 to 1.
import { useEffect, useId, useRef, type CSSProperties, type KeyboardEvent } from "react";
import "../widgets/tc-dial.js";
import "../widgets/jsx";
import type { ChoiceProps, DialProps, LampProps, PanelProps, PickProps, ScreenProps, SwitchProps, TrimProps } from "../lib/wrap";

export function WrapDial({ label, value, onChange, size = 132 }: DialProps) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const h = () => onChange(Number((el as HTMLElement & { value: number }).value) / 10);
    el.addEventListener("input", h);
    return () => el.removeEventListener("input", h);
  }, [onChange]);
  return <tc-dial ref={ref} min="0" max="10" step="0.1" value={String(Math.round(value * 100) / 10)} label={label} style={{ "--size": `${size}px` } as CSSProperties} />;
}

export const WrapSwitch = ({ label, on, onToggle }: SwitchProps) => (
  <button type="button" className={`btn${on ? "" : " quiet"}`} aria-pressed={on} onClick={onToggle}>{label}: {on ? "on" : "off"}</button>
);

export const WrapLamp = ({ label, on }: LampProps) => <span className="w-lamp" data-on={on}>{on ? label : `Not ${label.toLowerCase()}`}</span>;

/** One of a few: its name over a .seg */
export const WrapChoice = ({ label, options, value, onPick }: ChoiceProps) => (
  <div className="w-choice">
    <span className="w-choice-l" aria-hidden="true">{label}</span>
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onPick(o.id)}>{o.label}</button>)}
    </div>
  </div>
);

/** One of many: a centred grid that wraps evenly, a radio group to the keyboard and a screen reader. One option is in
 *  the tab order (the picked one, else the first); arrow keys move the pick, Home and End go to the ends. */
export function WrapPick({ label, options, value, onPick }: PickProps) {
  const box = useRef<HTMLDivElement>(null);
  const at = Math.max(0, options.findIndex((o) => o.id === value));
  function key(e: KeyboardEvent<HTMLDivElement>) {
    const n = options.length;
    const to = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: n - 1 }[e.key];
    if (to === undefined || !n) return;
    e.preventDefault();
    const i = (to + n) % n;
    onPick(options[i].id);
    box.current?.querySelectorAll<HTMLElement>("[role=radio]")[i]?.focus();
  }
  return (
    <div className="w-pick" role="radiogroup" aria-label={label} ref={box} onKeyDown={key}>
      {options.map((o, i) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} tabIndex={i === at ? 0 : -1} onClick={() => onPick(o.id)}>
          <b>{o.label}</b>{o.sub ? <small>{o.sub}</small> : null}
        </button>
      ))}
    </div>
  );
}

/** A figure the page draws, in a panel with its caption. */
export const WrapScreen = ({ title, sub, children }: ScreenProps) => (
  <figure className="w-screen">
    <div className="w-screen-glass">{children}</div>
    <figcaption><b>{title}</b>{sub ? <span>{sub}</span> : null}</figcaption>
  </figure>
);

/** A value from a range: a labelled slider with the value said beside it. A log range moves evenly in orders of
 *  magnitude (the slider runs 0 to 1000 underneath). */
export function WrapTrim({ label, value, min, max, log, step, unit, format, onChange }: TrimProps) {
  const id = useId();
  const lo = log ? Math.log(min) : min, hi = log ? Math.log(max) : max;
  const at = log ? ((Math.log(value) - lo) / (hi - lo)) * 1000 : value;
  const from = (x: number) => (log ? Math.exp(lo + (x / 1000) * (hi - lo)) : x);
  const said = format ? format(value) : `${Number(value.toPrecision(3))}${unit ? ` ${unit}` : ""}`;
  return (
    <div className="w-trim">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="range" min={log ? 0 : min} max={log ? 1000 : max} step={log ? 1 : step ?? (max - min) / 1000} value={at}
        aria-valuetext={said} onChange={(e) => onChange(from(Number(e.target.value)))} />
      <output htmlFor={id}>{said}</output>
    </div>
  );
}

export const WrapPanel = ({ title, sub, knobs, controls, foot }: PanelProps) => (
  <section className="panel w-panel" data-wrap="kit">
    <h2>{title}</h2>
    {sub ? <p className="note">{sub}</p> : null}
    <div className="w-knobs">{knobs}</div>
    {controls ? <div className="controls">{controls}</div> : null}
    {foot ? <div className="controls">{foot}</div> : null}
  </section>
);
