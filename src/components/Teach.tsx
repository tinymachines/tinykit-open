// Teaching a tiny model on the device, in three pieces (for the sensor lab on tinykit's lab page; the sums are
// lib/sense and lib/teach):
//   FeatureMeter  one named feature now: its plain name, its reading in its unit, a bar, and where the quiet was
//                 when the reader calibrated
//   TeachButton   hold it while something happens and let go when it stops: a press with a pointer, a finger or the
//                 Space or Enter key; long-pressing on a phone does not open the browser's own menu
//   RuleReadout   the model's rule in words, its light and how many times it has fired, and how it did on what it
//                 was taught
import { useEffect, useRef, useState } from "react";
import { useCopy } from "../lib/copy";
import { Meter } from "./Meter";

/** One named feature now. `value` null: its sensor gives nothing (off, or not on this device). */
export function FeatureMeter({ id, name, value, min = 0, max = 1, unit = "", digits = 0, quiet, on = false, note }: {
  id: string; name: string; value: number | null; min?: number; max?: number; unit?: string; digits?: number;
  /** the quiet state's reading, from the reader's calibration, drawn as a mark */
  quiet?: number | null;
  /** read by the model: drawn in the second colour */
  on?: boolean;
  note?: string;
}) {
  const t = useCopy();
  const say = (v: number) => `${v.toFixed(digits)}${unit ? (/^[°/%]/.test(unit) ? unit : ` ${unit}`) : ""}`;
  const text = value == null ? t("kit.feature.none") : say(value);
  return (
    <div className={`feature-meter${value == null ? " idle" : ""}`} data-k="feature-meter" data-id={id} data-on={on ? "yes" : "no"}>
      <p className="fm-head"><span className="fm-name">{name}</span> <b className="fm-value" data-k="feature-value">{text}</b></p>
      <Meter value={value ?? min} min={min} max={max} label={name} valueText={text} tone={on ? "teal" : "brand"}
        marks={quiet != null && Number.isFinite(quiet) ? [{ at: Math.max(min, Math.min(max, quiet)), label: t("kit.feature.quiet", { v: say(quiet) }) }] : []} />
      {note && <p className="note fm-note">{note}</p>}
    </div>
  );
}

/** Hold while it happens: `onHold` when the press starts, `onLetGo` when it ends however it ends (let go, the finger
 *  slides off and is lost, the page loses focus). `count` is how many moments of this name are kept. */
export function TeachButton({ name, onHold, onLetGo, count, disabled = false, quiet = false }: {
  name: string; onHold: () => void; onLetGo: () => void; count?: number; disabled?: boolean;
  /** the calibrating button: the quiet state, said so */
  quiet?: boolean;
}) {
  const t = useCopy();
  const [held, setHeld] = useState(false);
  const heldRef = useRef(false);
  const hold = () => { if (heldRef.current || disabled) return; heldRef.current = true; setHeld(true); onHold(); };
  const letGo = () => { if (!heldRef.current) return; heldRef.current = false; setHeld(false); onLetGo(); };
  const letGoRef = useRef(letGo);
  letGoRef.current = letGo;
  useEffect(() => {
    const away = () => letGoRef.current();
    window.addEventListener("blur", away);
    document.addEventListener("visibilitychange", away);
    return () => { window.removeEventListener("blur", away); document.removeEventListener("visibilitychange", away); away(); };
  }, []);
  useEffect(() => { if (disabled) letGoRef.current(); }, [disabled]);
  return (
    <button type="button" className={`btn teach-button${quiet ? " quiet-state" : ""}`} data-k="teach-button" aria-pressed={held} disabled={disabled}
      onPointerDown={(e) => { if (e.button !== 0) return; e.currentTarget.setPointerCapture?.(e.pointerId); hold(); }}
      onPointerUp={letGo} onPointerCancel={letGo} onLostPointerCapture={letGo}
      onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); hold(); } }}
      onKeyUp={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); letGo(); } }}
      onContextMenu={(e) => e.preventDefault()}>
      <span className="tb-dot" aria-hidden="true" />
      <span className="tb-words">{held ? t(quiet ? "kit.teach.calibrating" : "kit.teach.holding", { name }) : t(quiet ? "kit.teach.calibrate" : "kit.teach.hold", { name })}</span>
      {count != null && <span className="tb-count" data-k="teach-count">{t("kit.teach.count", { n: count })}</span>}
    </button>
  );
}

/** The model's rule in words, its light, its count. `rule` null: no model yet. */
export function RuleReadout({ name, rule, firing, count, right, of, idle }: {
  name: string; rule: string | null; firing: boolean; count: number;
  /** how many of the examples it was taught it gets right, of how many */
  right?: number; of?: number;
  /** why the light is not reading (a sensor it needs is off), in words */
  idle?: string;
}) {
  const t = useCopy();
  const on = !!rule && firing && !idle;
  return (
    <div className={`rule-readout${on ? " on" : ""}`} data-k="rule-readout" data-firing={on ? "yes" : "no"}>
      <p className="rr-light" role="status" data-k="rule-light">
        <span className="rr-dot" aria-hidden="true" />
        <span>{!rule ? t("kit.rule.none") : idle ? idle : on ? t("kit.rule.firing", { name }) : t("kit.rule.quiet", { name })}</span>
        {rule && <span className="rr-count" data-k="rule-count">{t("kit.rule.count", { n: count })}</span>}
      </p>
      {rule && <p className="rr-words" data-k="rule-words">{rule}</p>}
      {rule && right != null && of != null && <p className="note" data-k="rule-right">{t("kit.rule.right", { right, n: of, p: of ? Math.round((100 * right) / of) : 0 })}</p>}
    </div>
  );
}
