// The app pad: every app on the kit as its mark (marks only, the name a tip), on its own theme's ground with a light
// border, in one panel with no scroll (lib/fleet fitGrid sizes the icons to the room there is), a tap to go there. It
// hangs from the header like the Menu: the same box under the header's right edge, in the Menu's colours, so the
// pressed button and the panel read as one tab and its body. Escape, the button again, or a press anywhere that is
// not one of its links close it: the page behind, the header, the pad's own title and the room between its icons.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { fitGrid, type Fleet } from "../lib/fleet";
import { PadGrid } from "./PadGrid";
import { hold } from "../lib/hold";
import { useCopy } from "../lib/copy";

export function AppPadButton({ open, onToggle, btn }: { open: boolean; onToggle: () => void; btn: React.RefObject<HTMLButtonElement | null> }) {
  const t = useCopy();
  return (
    <button type="button" ref={btn} className="head-btn apps-btn" data-k="head-apps" aria-expanded={open} aria-haspopup="dialog" aria-label={t("kit.header.apps")} title={t("kit.header.apps")} onClick={onToggle}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor">
        {[3, 10, 17].flatMap((y) => [3, 10, 17].map((x) => <rect key={`${x},${y}`} x={x} y={y} width="4.5" height="4.5" rx="1" />))}
      </svg>
    </button>
  );
}

export function AppPad({ fleet, open, onClose, anchor }: { fleet: Fleet; open: boolean; onClose: () => void; anchor: React.RefObject<HTMLButtonElement | null> }) {
  const sheet = useRef<HTMLDivElement>(null);
  const t = useCopy();
  const [at, setAt] = useState({ top: 60, right: 18, head: 63, w: 360, h: 600 });
  // where the panel goes: its top on the button's foot, its right edge on the header's last button (the Menu's), as wide
  // as the Menu's panel; and the room under it, for the grid
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const b = anchor.current?.getBoundingClientRect(), head = anchor.current?.closest("header")?.getBoundingClientRect();
      // the right edge it keeps to is the header's corner's own (the box the buttons are in), which is the last button's as
      // the kit lays the corner out. Not the corner's last element: an app may lay the corner out itself
      // (frame.header.corner), and the last thing in it may be the app's, of any size or none, or the button may be inside
      // something of the app's (the example's check caught a pad with no width that way).
      const last = (anchor.current?.closest(".head-btns") ?? anchor.current?.parentElement?.lastElementChild)?.getBoundingClientRect() ?? b;
      if (!b || !last) return;
      const vw = document.documentElement.clientWidth, vh = innerHeight;
      const right = Math.max(8, vw - last.right), w = Math.min(440, vw - right - 8);
      setAt({ top: b.bottom - 1, right, head: head?.bottom ?? b.bottom, w, h: vh - b.bottom - 24 });
    };
    place(); addEventListener("resize", place);
    return () => removeEventListener("resize", place);
  }, [open, anchor]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { onClose(); anchor.current?.focus(); } };
    // any press closes it, bar one on a link in the pad (it goes there) or on its own button (which toggles it)
    const c = (e: MouseEvent) => {
      const el = e.target as Element | null;
      if (anchor.current?.contains(el) || (sheet.current?.contains(el) && el?.closest("a"))) return;
      onClose();
    };
    addEventListener("keydown", k); addEventListener("click", c, true);
    sheet.current?.querySelector<HTMLElement>("a[aria-current]")?.focus({ preventScroll: true });
    const free = hold(() => [sheet.current, anchor.current?.closest("header") ?? null]);
    return () => { removeEventListener("keydown", k); removeEventListener("click", c, true); free(); };
  }, [open, onClose, anchor]);
  if (!open) return null;
  const apps = fleet.apps, pad = 14, title = 34;
  // marks only: no name under a mark, so a row is the mark and its cell's padding (6 and 2)
  const { cols, size } = fitGrid(apps.length, at.w - pad * 2, at.h - pad * 2 - title, 10, 0, 72, 8);
  return createPortal(
    <div className="tc-pad" data-k="app-pad">
      <div className="tc-pad-dim" style={{ top: at.head }} />
      <div className="tc-pad-sheet" ref={sheet} role="dialog" aria-label={t("kit.header.apps")} style={{ top: at.top, right: at.right, width: at.w, maxHeight: at.h, padding: pad }}>
        <p className="tc-pad-title">{t("kit.header.apps")} <span>{apps.length}</span></p>
        <PadGrid apps={apps} cols={cols} size={size} onHere={onClose} />
      </div>
    </div>,
    document.body,
  );
}
