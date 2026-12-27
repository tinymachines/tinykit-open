// A stepped sheet: "Step n of m" as its kicker, one sheet for the current step, Back and Next, and at the end one
// button whose words the caller gives. The caller owns the step; this keeps ?step= in the address so a reload lands
// on the same sheet, and moves the focus to the step's heading on a change. A step is reached only through the ones
// before it: ?step= past the first unanswered step is brought back to it, and Next and the end need every step so far
// answered. A step may carry a `side` (a picture beside it on a wide screen) and a `leaves` line under it (what leaves
// the device at this step). The check drives it by its marks: section[data-steps="<id>/<n>"], #steps-back,
// #steps-next, the end's own id. From an app (src/components/Steps.tsx). `Tiles` is a
// step's choices as big pressable tiles, one or several.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { navigate, useSearch } from "../lib/router";

export interface Step {
  id: string;
  /** the question or the verb, as the sheet's heading */
  title: string;
  lede?: string;
  /** beside the step on a wide screen (a picture); under it on a phone */
  side?: ReactNode;
  /** a line under the sheet: what leaves the device at this step */
  leaves?: string;
  render: () => ReactNode;
  /** whether Next may be pressed: the step's answer is there */
  canNext: () => boolean;
}
export interface End { id: string; label: string; working?: string; onPress: () => Promise<void> | void }

function withStep(q: URLSearchParams, n: number): string {
  const out = new URLSearchParams(q);
  if (n <= 1) out.delete("step"); else out.set("step", String(n));
  const s = out.toString();
  return `${location.pathname}${s ? `?${s}` : ""}${location.hash}`;
}

export function Steps({ id, steps, step, onStep, end, foot }: { id: string; steps: Step[]; step: number; onStep: (n: number) => void; end?: End; foot?: ReactNode }) {
  const q = useSearch();
  const open = steps.findIndex((x) => !x.canNext());
  const reach = open < 0 ? steps.length : open + 1;
  const n = Math.min(Math.max(1, step), reach);
  const s = steps[n - 1];
  const last = n === steps.length;
  const head = useRef<HTMLHeadingElement>(null);
  const was = useRef(n);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const wanted = Math.min(Math.max(1, Number(q.get("step")) || 1), steps.length);
  const asked = Math.min(wanted, reach);
  useEffect(() => {
    if (asked !== n) onStep(asked);
    if (asked !== wanted) navigate(withStep(q, asked), { replace: true, scroll: false });
  }, [asked, wanted, n, onStep, q]);
  useEffect(() => { if (was.current !== n) { was.current = n; head.current?.focus(); } }, [n]);
  const go = (to: number) => { setSaid(""); onStep(to); navigate(withStep(q, to), { scroll: false }); };
  const press = async () => {
    if (!end || busy) return;
    setSaid(""); setBusy(true);
    try { await end.onPress(); } catch (e) { setSaid(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const ok = steps.slice(0, n).every((x) => x.canNext());
  return (
    <>
      <section className={`sheet steps-step${s.side ? " has-side" : ""}`} data-steps={`${id}/${n}`} aria-labelledby={`${id}-steps-title`}>
        <div className="steps-main">
          <p className="kicker" aria-current="step">Step {n} of {steps.length}</p>
          <h2 id={`${id}-steps-title`} ref={head} tabIndex={-1}>{s.title}</h2>
          {s.lede ? <p className="lede steps-lede">{s.lede}</p> : null}
          {s.render()}
          <p className="controls">
            <button type="button" className="btn quiet" id="steps-back" disabled={n <= 1 || busy} onClick={() => go(n - 1)}>Back</button>
            {last && end
              ? <button type="button" className="btn" id={end.id} disabled={!ok || busy} aria-busy={busy || undefined} onClick={() => void press()}>{busy ? (end.working ?? end.label) : end.label}</button>
              : <button type="button" className="btn" id="steps-next" disabled={!ok || last} onClick={() => go(n + 1)}>Next</button>}
          </p>
          {said ? <p className="note" role="alert">{said}</p> : null}
          {foot}
        </div>
        {s.side ? <div className="steps-side">{s.side}</div> : null}
      </section>
      {s.leaves ? <p className="src steps-leaves">{s.leaves}</p> : null}
    </>
  );
}

export interface TileOption { value: string; label: string; hint?: string }

/** A step's choices as tiles: one chosen, or several with `many`; chosen is ink-filled and marked with a check, never colour alone. */
export function Tiles({ options, value, onPick, many = false, label }: { options: TileOption[]; value: string | string[] | undefined; onPick: (v: string) => void; many?: boolean; label?: string }) {
  const on = (v: string) => (Array.isArray(value) ? value.includes(v) : value === v);
  return (
    <div className={`tiles${many ? " many" : ""}`} role="group" aria-label={label}>
      {options.map((o) => (
        <button type="button" key={o.value} className="tile" data-option={o.value} aria-pressed={on(o.value)} onClick={() => onPick(o.value)}>
          <span className="tile-mark" aria-hidden="true">{on(o.value) ? "✓" : ""}</span>
          <span className="tile-words"><b>{o.label}</b>{o.hint ? <small>{o.hint}</small> : null}</span>
        </button>
      ))}
    </div>
  );
}
