// The app pad's grid (from components/AppPad): every app on the kit as its mark, on its own theme's ground with a
// light border, a tap to go there. The header's pad (AppPad) and the full-screen one both draw it; the caller sizes
// it with lib/fleet fitGrid.
//
// Marks only. The name is not lost: it is the link's accessible name (aria-label, what a screen reader says), and a
// tip over the mark shows it on hover, on the keyboard's focus, and on a long press on a touch screen (half a second
// held still), which then does not go to the app: the finger lifted after a long press shows the name for a moment
// and stays. The phone's own menu for a held link (iOS's preview, Android's) is held off on the pad's links, so the
// press is the pad's.
import { useRef } from "react";
import { isHere, type FleetApp } from "../lib/fleet";

const LONG = 500;   // ms a finger is held still before the name shows
const SHOWN = 1500; // ms the name stays after the finger lifts

export function PadGrid({ apps, cols, size, onHere }: { apps: FleetApp[]; cols: number; size: number; onHere?: () => void }) {
  const press = useRef<{ timer: number; x: number; y: number; long: boolean; el: HTMLElement } | null>(null);
  const hide = useRef(0);
  const clear = () => { const p = press.current; if (p) clearTimeout(p.timer); };
  return (
    <ul className="tc-pad-grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {apps.map((a) => {
        const here = isHere(a), mark = a.dark && a.logoDark ? a.logoDark : a.logo;
        return (
          <li key={a.id}>
            <a className="tc-pad-app" href={a.site} aria-label={a.name} aria-current={here && onHere ? "page" : undefined} data-id={a.id}
              onPointerDown={(e) => {
                if (e.pointerType !== "touch") return;
                clear(); clearTimeout(hide.current);
                const el = e.currentTarget;
                document.querySelectorAll(".tc-pad-app[data-tip]").forEach((x) => x.removeAttribute("data-tip"));
                press.current = { x: e.clientX, y: e.clientY, long: false, el, timer: window.setTimeout(() => { if (press.current) { press.current.long = true; el.setAttribute("data-tip", ""); } }, LONG) };
              }}
              onPointerMove={(e) => { const p = press.current; if (p && !p.long && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 10) { clear(); press.current = null; } }}
              onPointerUp={() => { const p = press.current; clear(); if (p?.long) hide.current = window.setTimeout(() => p.el.removeAttribute("data-tip"), SHOWN); else press.current = null; }}
              onPointerCancel={() => { const p = press.current; clear(); p?.el.removeAttribute("data-tip"); press.current = null; }}
              onContextMenu={(e) => e.preventDefault()}
              onClick={(e) => {
                // a long press shows the name and goes nowhere
                if (press.current?.long) { e.preventDefault(); press.current = null; return; }
                press.current = null;
                if (here && onHere) { e.preventDefault(); onHere(); }
              }}>
              <span className="tc-pad-icon" style={{ width: size, height: size, background: a.ground ?? "var(--sheet)" }}>
                {mark ? <img src={mark} alt="" width={Math.round(size * 0.7)} height={Math.round(size * 0.7)} loading="lazy" draggable={false} /> : <b aria-hidden="true" style={{ color: a.brand ?? "var(--ink)", fontSize: Math.round(size * 0.36) }}>{a.name.slice(0, 1)}</b>}
              </span>
              <span className="tc-pad-tip" aria-hidden="true">{a.name}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
