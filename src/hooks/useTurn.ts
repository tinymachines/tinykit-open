// A value turned like a knob: dragged up (more) or down (less), the wheel while it has the focus (so a page scrolls
// past it), the arrow keys, Page Up and Down for a tenth, Home and End for the ends; a slider to a screen reader, its
// value in words. A log range turns evenly in orders of magnitude; `step` snaps a linear one. Returns the props for
// the element that turns, and `at`, where the value sits from 0 to 1 (for drawing its pointer). From an app's pedal
// (the Knob and the Trimpot, which wrote it twice). The look is the app's.
//   const t = useTurn({ value, min: 0, max: 10, onChange, label: "Gain", format: (v) => v.toFixed(1) });
//   <div className="knob" {...t.props} style={{ rotate: `${-135 + 270 * t.at}deg` }} />
import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";

const clamp = (x: number) => Math.min(1, Math.max(0, x));

export function useTurn({ value, min = 0, max = 1, log = false, step, onChange, label, format, unit, travel = 180 }: {
  value: number; min?: number; max?: number; log?: boolean; step?: number; onChange: (v: number) => void;
  label: string; format?: (v: number) => string; unit?: string;
  /** pixels of drag for the whole sweep */
  travel?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const lo = log ? Math.log(min) : min, hi = log ? Math.log(max) : max;
  const at = clamp(((log ? Math.log(value) : value) - lo) / (hi - lo || 1));
  const from = (x: number) => { const v = log ? Math.exp(lo + clamp(x) * (hi - lo)) : lo + clamp(x) * (hi - lo); return step && !log ? Math.min(max, Math.max(min, min + Math.round((v - min) / step) * step)) : v; };
  const live = useRef({ at, from, onChange }); live.current = { at, from, onChange };
  const drag = useRef<{ y: number; at: number } | null>(null);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    const h = (e: WheelEvent) => { if (document.activeElement !== d) return; e.preventDefault(); const l = live.current; l.onChange(l.from(l.at - Math.sign(e.deltaY) * 0.02)); };
    d.addEventListener("wheel", h, { passive: false });
    return () => d.removeEventListener("wheel", h);
  }, []);
  const said = format ? format(value) : `${Number(value.toPrecision(3))}${unit ? ` ${unit}` : ""}`;
  const by = step && !log ? step / (max - min) : 0.01;
  const props = {
    ref, role: "slider", tabIndex: 0, "aria-label": label, "aria-valuemin": min, "aria-valuemax": max, "aria-valuenow": value, "aria-valuetext": said,
    style: { touchAction: "none" as const },
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => { e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.focus(); drag.current = { y: e.clientY, at }; },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => { const d = drag.current; if (d) onChange(from(d.at + (d.y - e.clientY) / travel)); },
    onPointerUp: () => { drag.current = null; },
    onPointerCancel: () => { drag.current = null; },
    onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => {
      const d = ({ ArrowUp: by, ArrowRight: by, ArrowDown: -by, ArrowLeft: -by, PageUp: 0.1, PageDown: -0.1 } as Record<string, number>)[e.key];
      if (d !== undefined) onChange(from(at + d)); else if (e.key === "Home") onChange(min); else if (e.key === "End") onChange(max); else return;
      e.preventDefault();
    },
  };
  return { props, at, said };
}
