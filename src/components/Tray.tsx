// A panel that is a drawer on a phone: one <dialog> for both. Under 600px it is modal, the whole width, anchored to
// the bottom edge, rising over the dimmed page, scrolling inside, riding above the keyboard (the visual viewport sets
// --kb), and it closes on Escape or the phone's back, a tap on the dim, or a drag down on its handle; the drawer
// itself takes the focus, so nothing in it looks pressed before it is. Wider, it is a modal panel in the middle
// (`desk="modal"`, the default), or shown without a backdrop beside the page, placed by the owner's class. The owner
// mounts it while open and takes it down in onClose; the focus goes back to what opened it.
//   {open ? <Tray label="Ask the author" onClose={() => setOpen(false)}>...</Tray>: null}
// v0.3.167: `close` puts the kit's CloseButton at its top right, one a screen reader reaches (the handle is hidden
// from it, and a modal panel has none); a drag down anywhere in it closes it too, from the top of its scroll (not on
// a field or a slider, nor on anything marked data-tray-stay). Its rules are in the kiosk layer, so an app's own
// layered CSS can place it; --tray-dim (how much of the ink dims the page, 38% when unsaid) and --tray-w (a modal
// panel's width) are the knobs. A modal panel sits in the middle between the screen's safe areas; on a short screen
// (a phone on its side) it is wider, up to 720 px, and slimmer.
import { useLayoutEffect, useRef, type ReactNode, type PointerEvent, type MouseEvent, type SyntheticEvent } from "react";
import { CloseButton } from "./CloseButton";

const PHONE = "(max-width: 599px)";

const STAY = "input, textarea, select, [contenteditable], [data-tray-stay], tc-param, tc-dial, tc-scrub";
const DROP = 80;   // pixels down that close it

export function Tray({ id, className, label, labelledBy, onClose, desk = "modal", close, children }: {
  id?: string; className?: string; label?: string; labelledBy?: string; onClose: () => void;
  /** a close button at its top right: true for the kit's words ("Close"), or its own ("Close the drawer") */
  close?: boolean | string;
  /** wider than a phone: a modal panel in the middle, or a panel beside the page that the owner's class places */
  desk?: "modal" | "beside";
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const phone = useRef(typeof matchMedia === "function" && matchMedia(PHONE).matches).current;   // decided when it opens
  const y0 = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);
  useLayoutEffect(() => { onCloseRef.current = onClose; });
  useLayoutEffect(() => {   // layout: the cleanup closes it while it is still in the page, so the focus goes back to the opener
    const d = ref.current; if (!d) return;
    if (phone) { d.showModal(); d.focus({ preventScroll: true }); } else if (desk === "modal") d.showModal(); else d.show();
    const vv = window.visualViewport;
    const fit = () => { if (vv) d.style.setProperty("--kb", `${Math.max(0, innerHeight - vv.height - vv.offsetTop)}px`); };
    if (phone && vv) { fit(); vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit); }
    // a drag down from the top of its scroll closes it: touch events, so the browser's own scroll never cancels it
    let t0: { y: number; x: number } | null = null, dy = 0;
    const tstart = (e: TouchEvent) => {
      const el = e.target as Element | null;
      t0 = e.touches.length === 1 && d.scrollTop <= 0 && !el?.closest?.(`${STAY}, .tray-handle`) ? { y: e.touches[0].clientY, x: e.touches[0].clientX } : null; dy = 0;
    };
    const tmove = (e: TouchEvent) => {
      if (!t0) return;
      const ny = e.touches[0].clientY - t0.y, nx = e.touches[0].clientX - t0.x;
      if (d.scrollTop > 0 || ny < 0 || (dy === 0 && Math.abs(nx) > Math.abs(ny))) { t0 = null; d.style.transform = ""; return; }
      dy = ny; if (e.cancelable) e.preventDefault();
      d.style.transform = `translateY(${dy}px)`;
    };
    const tend = () => { if (!t0) return; t0 = null; d.style.transform = ""; if (dy > DROP) onCloseRef.current(); };
    d.addEventListener("touchstart", tstart, { passive: true });
    d.addEventListener("touchmove", tmove, { passive: false });
    d.addEventListener("touchend", tend); d.addEventListener("touchcancel", tend);
    return () => {
      if (vv) { vv.removeEventListener("resize", fit); vv.removeEventListener("scroll", fit); }
      d.removeEventListener("touchstart", tstart); d.removeEventListener("touchmove", tmove); d.removeEventListener("touchend", tend); d.removeEventListener("touchcancel", tend);
      if (d.open) d.close();
    };
  }, [phone, desk]);
  const cancel = (e: SyntheticEvent) => { e.preventDefault(); onClose(); };
  const tap = (e: MouseEvent<HTMLDialogElement>) => {   // a tap on the dim: the dialog is the target and the point is outside its box
    const d = ref.current; if (!d || e.target !== d) return;
    const r = d.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) onClose();
  };
  const start = (e: PointerEvent) => { y0.current = e.clientY; (e.target as HTMLElement).setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent) => { const d = ref.current; if (y0.current === null || !d) return; d.style.transform = `translateY(${Math.max(0, e.clientY - y0.current)}px)`; };
  const end = (e: PointerEvent) => { const d = ref.current; if (y0.current === null || !d) return; const dy = e.clientY - y0.current; y0.current = null; d.style.transform = ""; if (dy > DROP) onClose(); };
  return (
    <dialog ref={ref} id={id} tabIndex={-1} className={`tray${phone ? " tray-phone" : desk === "modal" ? " tray-modal" : " tray-beside"}${className ? ` ${className}` : ""}`}
      aria-label={label} aria-labelledby={labelledBy} onCancel={cancel} onClick={tap} data-k="tray">
      {phone ? <div className="tray-handle" aria-hidden="true" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end} /> : null}
      {close ? <CloseButton className="tray-close" onClose={onClose} label={typeof close === "string" ? close : undefined} /> : null}
      {children}
    </dialog>
  );
}
