// Steady panels. A live panel grows once and stays: an element marked data-steady keeps the tallest height it has
// reached as its min-height, so a reading that wraps to a second line moves what is below it one time and no more.
// The height is let go when the element's width changes (a turned phone, a resized window), since then every line
// breaks anew.
//   <section class="panel" data-steady>...</section>      any markup; the frame's header starts the watch (watchSteady)
//   useSteady(ref)                                         one element, from a component
//   steadyReset(el)                                        let it go by hand (its content has changed for good)
// With it in styles/controls.css: .n.fix (a number in a slot as wide as its longest form, style="--ch: 8") and
// .one-line (a live label that ends in an ellipsis instead of wrapping).
import { useEffect, type RefObject } from "react";

export interface Kept { w: number; h: number }
/** The ratchet, as plain numbers: what to keep after the element measures w by h. A new width starts over at this
 *  height; the same width keeps the taller of the two. `grew` says the min-height must be written again. */
export function steadyStep(prev: Kept | undefined, w: number, h: number): Kept & { grew: boolean; fresh: boolean } {
  if (!prev || Math.abs(w - prev.w) > 1) return { w, h, grew: true, fresh: true };
  return h > prev.h + 0.5 ? { w: prev.w, h, grew: true, fresh: false } : { ...prev, grew: false, fresh: false };
}

const kept = new WeakMap<Element, Kept>();
const size = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return { w: r.width, h: r.height }; };

function hold(el: HTMLElement) {
  let { w, h } = size(el);
  if (h <= 0 || w <= 0) return;   // not shown: nothing to keep
  const was = kept.get(el);
  if (!was || Math.abs(w - was.w) > 1) { el.style.minHeight = ""; ({ w, h } = size(el)); }   // a new width: its natural height first
  const now = steadyStep(was, w, h);
  kept.set(el, { w: now.w, h: now.h });
  if (!now.grew) return;
  // min-height in the element's own pixels: less its padding and borders when its box is a content box, and scaled
  // back if the page is zoomed (the measure is in screen pixels there). One correction, never a climb.
  const cs = getComputedStyle(el);
  const extra = cs.boxSizing === "border-box" ? 0 : parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
  let min = Math.max(0, now.h - extra);
  el.style.minHeight = `${min.toFixed(1)}px`;
  const after = size(el).h;
  if (after > now.h + 0.5 && after > 0) { min = min * (now.h / after); el.style.minHeight = `${min.toFixed(1)}px`; }
  el.dataset.steadyAt = String(Math.round(now.h));
}

let ro: ResizeObserver | undefined;
const observer = () => (ro ??= new ResizeObserver((entries) => { for (const e of entries) hold(e.target as HTMLElement); }));

/** Keep one element steady; the returned function lets it go. */
export function steady(el: HTMLElement): () => void {
  if (typeof ResizeObserver === "undefined") return () => {};
  observer().observe(el);
  return () => { ro?.unobserve(el); steadyReset(el); };
}
/** Let an element's kept height go; it starts over from its next measure. */
export function steadyReset(el: HTMLElement) { kept.delete(el); el.style.minHeight = ""; delete el.dataset.steadyAt; }

export function useSteady(ref: RefObject<HTMLElement | null>, on = true) {
  useEffect(() => { const el = ref.current; if (!on || !el) return; return steady(el); }, [ref, on]);
}

let watching = false;
/** Watch the whole page for [data-steady], now and as it changes. Idempotent; the kit's header calls it. */
export function watchSteady() {
  if (watching || typeof document === "undefined" || typeof ResizeObserver === "undefined" || typeof MutationObserver === "undefined") return;
  watching = true;
  const take = (root: ParentNode) => { for (const el of root.querySelectorAll<HTMLElement>("[data-steady]")) observer().observe(el); };
  take(document);
  new MutationObserver((list) => {
    for (const m of list) for (const n of m.addedNodes) {
      if (!(n instanceof HTMLElement)) continue;
      if (n.hasAttribute("data-steady")) observer().observe(n);
      if (n.firstElementChild) take(n);
    }
  }).observe(document.body, { childList: true, subtree: true });
}
