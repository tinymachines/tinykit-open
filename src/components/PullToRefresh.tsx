// Pull down to refresh, on every page of every app, rendered by the header. A finger at the very top of the page that
// pulls down past the mark refreshes it (lib/refresh: the page's own refresh, else a reload). The kit's base.css
// turns the browser's own pull off (overscroll-behavior: none) and an installed app on an iPhone has none, so this is
// the one there is.
//
// It never starts on what a finger works on: a field, a canvas, the look view, a dial or a slider, an open dialog,
// anything marked data-no-refresh, or inside a panel that has itself been scrolled. A swipe more sideways than down
// is left alone. An app turns it off with pullToRefresh: false.
import { useEffect, useRef, useState } from "react";
import { refresh, refreshes } from "../lib/refresh";
import { useCopy } from "../lib/copy";

const MARK = 72;          // pixels of pull (after the drag's damping) that mean "refresh"
const SKIP = "input, textarea, select, [contenteditable], canvas, video, tc-look, tc-dial, tc-cel, tc-scrub, tc-hold, dialog[open], [data-no-refresh], [role=slider]";

function blocked(t: EventTarget | null): boolean {
  let el = t instanceof Element ? t : null;
  if (!el || el.closest(SKIP)) return true;
  for (; el && el !== document.body; el = el.parentElement) {
    const s = getComputedStyle(el);
    if (el.scrollTop > 0 && /(auto|scroll)/.test(s.overflowY)) return true;     // a panel scrolled within itself
    if (s.touchAction === "none" || s.touchAction === "pan-x") return true;     // a surface that takes the finger
  }
  return false;
}

export function PullToRefresh({ off }: { off?: boolean }) {
  const t = useCopy();
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const g = useRef<{ x: number; y: number; on: boolean; dead: boolean } | null>(null);
  const at = useRef(0);   // the pull, read when the finger lifts
  const show = (p: number) => { at.current = p; setPull(p); };
  useEffect(() => {
    if (off) return;
    const start = (e: TouchEvent) => {
      if (busy || e.touches.length !== 1 || window.scrollY > 0 || document.documentElement.scrollTop > 0 || blocked(e.target)) { g.current = null; return; }
      g.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, on: false, dead: false };
    };
    const move = (e: TouchEvent) => {
      const s = g.current;
      if (!s || s.dead) return;
      const dx = e.touches[0].clientX - s.x, dy = e.touches[0].clientY - s.y;
      if (!s.on) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { s.dead = true; return; }   // sideways: not ours
        if (dy < 0) { s.dead = true; return; }                                              // up: a scroll
        if (dy < 10) return;
        s.on = true;
      }
      if (e.cancelable) e.preventDefault();
      show(Math.max(0, Math.min(MARK * 1.6, dy * 0.5)));
    };
    const end = () => {
      const s = g.current;
      g.current = null;
      if (!s?.on) return;
      if (at.current < MARK) { show(0); return; }
      show(MARK);
      setBusy(true);
      void refresh().finally(() => { setBusy(false); show(0); });
    };
    document.addEventListener("touchstart", start, { passive: true });
    document.addEventListener("touchmove", move, { passive: false });
    document.addEventListener("touchend", end, { passive: true });
    document.addEventListener("touchcancel", end, { passive: true });
    return () => {
      document.removeEventListener("touchstart", start);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", end);
      document.removeEventListener("touchcancel", end);
    };
  }, [off, busy]);
  const ready = pull >= MARK;
  const said = busy ? (refreshes() ? t("kit.wait.refreshing") : t("kit.wait.reloading")) : ready ? t("kit.wait.letGo") : pull > 0 ? t("kit.wait.pull") : "";
  return (
    <div className={`ptr${pull > 0 || busy ? " on" : ""}${busy ? " busy" : ""}`} style={{ transform: `translate(-50%, ${Math.min(pull, MARK) - 8}px)` }} data-k="ptr" aria-hidden={!said}>
      <svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
        <circle cx="18" cy="18" r="14" className="ptr-track" />
        <circle cx="18" cy="18" r="14" className="ptr-fill" pathLength={100} strokeDasharray={`${busy ? 30 : Math.min(100, (pull / MARK) * 100)} 100`} />
      </svg>
      <span className="ptr-said" role="status">{said}</span>
    </div>
  );
}
