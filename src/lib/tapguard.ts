// A touch that scrolls never presses (scrolling a list of buttons "selected inadvertently"). On a phone a short drag,
// or a tap that stops a list still gliding, can land as a click on whatever is under the finger. So a click from a
// finger or a pen is dropped when the finger moved more than SLOP between down and up, when anything scrolled while
// it was down, or when a list the finger flung was still gliding as it came down. Only a fling counts (a touch the
// browser took for a scroll, then scrolling after it): a page scrolling by itself (a field brought into view, the
// keyboard opening, a heading focused) never eats the next tap. A mouse and the keyboard are never touched (a
// keyboard's click has no pointer before it). Installed once, in the capture phase on window, by the frame
// (components/SiteHeader) in every app unless defineApp says tapGuard: false; a shadow root's scrolls do not reach
// window, so the Menu's own root is watch()ed too. Made and tried on phones in an app (src/lib/tapguard.ts, 6281dd8),
// then taken into the kit.
const SLOP = 8;      // CSS px a finger may wander and still be a tap
const SETTLE = 250;  // ms after a fling's last scroll in which a touch is taken as stopping it, not pressing

let lastScroll = 0;
let flung = false;   // the last touch became a scroll, and nothing has been touched since
let down: { x: number; y: number; up: boolean; moved: boolean; scrolled: boolean; gliding: boolean } | null = null;

const onScroll = () => { lastScroll = performance.now(); if (down && !down.up) down.scrolled = true; };

/** Count a shadow root's scrolls too (scroll events stop at their root). */
export function watch(root: ShadowRoot | Document) {
  root.addEventListener("scroll", onScroll, { capture: true, passive: true });
}

let installed = false;
export function installTapGuard() {
  if (installed) return;
  installed = true;
  watch(document);
  window.addEventListener("pointerdown", (e) => {
    down = e.pointerType === "mouse" ? null
      : { x: e.clientX, y: e.clientY, up: false, moved: false, scrolled: false, gliding: flung && performance.now() - lastScroll < SETTLE };
    flung = false;
  }, { capture: true, passive: true });
  window.addEventListener("pointermove", (e) => {
    if (down && !down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > SLOP) down.moved = true;
  }, { capture: true, passive: true });
  window.addEventListener("pointerup", () => { if (down) down.up = true; }, { capture: true, passive: true });
  window.addEventListener("pointercancel", () => { if (down) flung = true; down = null; }, { capture: true, passive: true });
  window.addEventListener("click", (e) => {
    const d = down;
    down = null;
    if (!d || e.detail === 0) return;
    if (d.moved || d.scrolled || d.gliding || Math.hypot(e.clientX - d.x, e.clientY - d.y) > SLOP) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, { capture: true });
}
