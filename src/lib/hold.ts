// The page held still while something is over it: the Menu open, a busy cover up. While any hold is on, a press
// (pointerdown, mousedown, touchstart, click) or a scroll (wheel, touchmove) whose path does not pass through one of
// the holds' own elements is dropped before any handler sees it, and the document does not scroll. The overlay's own
// parts (the Menu's panel and its dim, the header with its Menu button, the busy card) say which they are: each hold
// names them, and a press there goes on as ever (the dim's own tap still closes the Menu, and the page under it never
// hears it). The keyboard is left alone: Escape closes, Tab is the overlay's to keep.
//
//   const release = hold(() => [document.querySelector(".tc-head"), menuElement]);
//   ... release();
type Allow = () => (Element | null | undefined)[];

const holds = new Map<symbol, Allow>();

function allowed(e: Event): boolean {
  const path = e.composedPath();
  for (const get of holds.values()) for (const el of get()) if (el && path.includes(el)) return true;
  return false;
}
// only the reader's own presses: a click the page makes itself (download() saving a file) is the page's intent
const press = (e: Event) => { if (e.isTrusted && !allowed(e)) { e.preventDefault(); e.stopImmediatePropagation(); } };
/** A scroll goes on only inside something that can scroll, within one of the holds' elements (the Menu's list of
 *  pages); anywhere else, the Menu's dim included, it is stopped, since the browser would pass it on to the page
 *  under the overlay (Chrome does, overflow hidden or not). */
function scrollsInside(e: Event): boolean {
  const roots = new Set<Element>();
  for (const get of holds.values()) for (const el of get()) if (el) roots.add(el);
  for (const n of e.composedPath()) {
    if (!(n instanceof Element)) continue;
    if (roots.has(n)) return false;
    const cs = getComputedStyle(n);
    if (/(auto|scroll)/.test(cs.overflowY) && n.scrollHeight > n.clientHeight + 1) return [...roots].some((r) => e.composedPath().includes(r));
  }
  return false;
}
const scroll = (e: Event) => { if (!scrollsInside(e)) e.preventDefault(); };
const PRESS = ["pointerdown", "mousedown", "touchstart", "click", "auxclick", "contextmenu"] as const;
const SCROLL = ["wheel", "touchmove"] as const;

function on() {
  for (const t of PRESS) window.addEventListener(t, press, { capture: true, passive: false });
  for (const t of SCROLL) window.addEventListener(t, scroll, { capture: true, passive: false });
  // the scrollbar's room kept only when there was a scrollbar (a desktop's classic one), so nothing shifts; a page too
  // short to scroll, or a phone's overlay scrollbar, has none to keep (scrollbar-gutter: stable would add one)
  const html = document.documentElement;
  if (innerWidth - html.clientWidth > 0) html.style.scrollbarGutter = "stable";
  html.classList.add("tc-held");
}
function off() {
  for (const t of PRESS) window.removeEventListener(t, press, { capture: true });
  for (const t of SCROLL) window.removeEventListener(t, scroll, { capture: true });
  document.documentElement.classList.remove("tc-held");
  document.documentElement.style.scrollbarGutter = "";
}

/** Hold the page; the elements `allow` returns (asked at each event) still take presses and scrolls. Returns the
 *  release; the page moves again when every hold is released. */
export function hold(allow: Allow): () => void {
  const id = Symbol("hold");
  holds.set(id, allow);
  if (holds.size === 1) on();
  return () => {
    if (!holds.delete(id)) return;
    if (holds.size === 0) off();
  };
}

/** Whether anything holds the page now (for a check). */
export const held = () => holds.size > 0;
