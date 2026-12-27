// TV mode. Every app's pages, as they are, projected for a television and its remote. Nothing is rebuilt for the TV:
// the same routes and components, with three things changed in one place.
//
//   1. The remote is the keyboard. A TV has four arrows, Select and Back. The arrows move focus to the nearest thing
//      that way (pickNext, below: geometry, the same on every TV, so no browser's own guess is relied on), Select
//      presses it, Back closes what is open or goes back. Where there is nothing to press that way, or the next thing
//      is more than a screen off, the page scrolls a step instead, so text between two buttons can be read.
//   2. Focus can always be seen. styles/chrome.css draws one large ring on whatever has it (html[data-tv]), over
//      every component's own, and a page always has something focused: the first control of the page's own content.
//   3. What a TV cannot do is not offered: [data-tv-hide] is taken off the page.
//
// On: the kit's TV shell (the user agent ends in TinyKitTV/), a TV's own browser (Tizen, webOS, Fire TV, Android TV,
// Vizio, a console), or ?tv=1 in the address on anything, kept for the tab's life; ?tv=0 turns it off the same way.
// The mode is set on <html data-tv> when this module is first read, before the page paints.
//
// A component that needs the arrows itself keeps them: a text field keeps left and right, a slider or a select its
// own axis, and anything inside [data-tv-keys] or with an ARIA role that takes arrows (a grid, a listbox, a menu, a
// tablist, an application) keeps all four while focus is in it.
//
// The remote's media keys are said as a "tv-key" event on window (detail: MediaPlayPause, MediaPlay, MediaPause,
// MediaStop, MediaTrackNext, MediaTrackPrevious, MediaFastForward, MediaRewind), the same event the kit's TV shell
// raises, whichever TV's key codes they came as.
import { here } from "./vignette";

export type Dir = "up" | "down" | "left" | "right";
export interface Box { left: number; top: number; right: number; bottom: number }

const TV_UA = /TinyKitTV|SMART-TV|SmartTV|Tizen|Web0S|WebOS|NetCast|HbbTV|BRAVIA|GoogleTV|Android TV|\bAFT[A-Z0-9]+\b|CrKey|VIZIO|PlayStation|Xbox/;
const KEY = "kit:tv";
const browser = typeof window !== "undefined" && typeof document !== "undefined";

/** should this page be in TV mode: the address says (and is remembered for the tab), else the device */
export function tvWanted(): boolean {
  if (!browser) return false;
  let said: string | null = null;
  try {
    const q = new URLSearchParams(here().search).get("tv");
    if (q === "1" || q === "0") sessionStorage.setItem(KEY, q);
    said = sessionStorage.getItem(KEY);
  } catch { /* no storage: the address and the device decide */
    said = new URLSearchParams(here().search).get("tv");
  }
  return said === "1" || (said !== "0" && TV_UA.test(navigator.userAgent));
}
if (browser && tvWanted()) document.documentElement.setAttribute("data-tv", "");

/** is the page in TV mode */
export const isTV = (): boolean => browser && document.documentElement.hasAttribute("data-tv");

/**
 * The next thing in a direction: of `boxes`, the one a person looking at the screen would expect, or -1.
 * A candidate lies that way when its centre is past the edge of `from` that faces it. The nearest wins, where
 * distance is the gap along the direction plus three times the gap across it (so the thing straight ahead beats a
 * nearer thing off to the side), and of two the same, the one whose centre lines up best.
 */
export function pickNext(from: Box, boxes: Box[], dir: Dir): number {
  const cx = (b: Box) => (b.left + b.right) / 2, cy = (b: Box) => (b.top + b.bottom) / 2;
  let best = -1, least = Infinity;
  boxes.forEach((b, i) => {
    let along: number, across: number, off: number;
    if (dir === "down" || dir === "up") {
      if (dir === "down" ? cy(b) <= from.bottom - 1 : cy(b) >= from.top + 1) return;
      along = Math.max(0, dir === "down" ? b.top - from.bottom : from.top - b.bottom);
      across = Math.max(0, b.left - from.right, from.left - b.right);
      off = Math.abs(cx(b) - cx(from));
    } else {
      if (dir === "right" ? cx(b) <= from.right - 1 : cx(b) >= from.left + 1) return;
      along = Math.max(0, dir === "right" ? b.left - from.right : from.left - b.right);
      across = Math.max(0, b.top - from.bottom, from.top - b.bottom);
      off = Math.abs(cy(b) - cy(from));
    }
    const d = along + across * 3 + off * 0.05;
    if (d < least) { least = d; best = i; }
  });
  return best;
}

const FOCUSABLE = 'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable=""], [contenteditable="true"]';
const ARROW_ROLES = new Set(["grid", "listbox", "menu", "menubar", "tablist", "tree", "treegrid", "radiogroup", "application", "combobox"]);
const DIRS: Record<string, Dir> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
// a TV's own codes for its media keys (Tizen, webOS, HbbTV), said the way a keyboard and the kit's shell say them
const MEDIA: Record<number, string> = { 415: "MediaPlay", 19: "MediaPause", 10252: "MediaPlayPause", 413: "MediaStop", 417: "MediaFastForward", 412: "MediaRewind", 10232: "MediaTrackPrevious", 10233: "MediaTrackNext" };
const MEDIA_KEYS = new Set(["MediaPlayPause", "MediaPlay", "MediaPause", "MediaStop", "MediaTrackNext", "MediaTrackPrevious", "MediaFastForward", "MediaRewind"]);
const BACK = new Set([10009, 461, 166]);   // Tizen, webOS, a browser's Back key

/** the element that has focus, through any shadow roots */
function active(): Element | null {
  let el: Element | null = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el && el !== document.body && el !== document.documentElement ? el : null;
}
/** the parent across a shadow boundary */
const up = (el: Element): Element | null => el.parentElement ?? ((el.getRootNode() as ShadowRoot).host ?? null);

/** can it be pressed and seen; and the part of the page it is pinned in: the nearest ancestor that is fixed or sticky
 *  (a header, a footer, a drawer), or null for the page's own flow */
function look(el: Element): { ok: boolean; pinned: Element | null } {
  const h = el as HTMLElement;
  if ((h as HTMLButtonElement).disabled || h.tabIndex < 0) return { ok: false, pinned: null };
  const r = h.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return { ok: false, pinned: null };
  let pinned: Element | null = null;
  for (let p: Element | null = el; p; p = up(p)) {
    if (p.hasAttribute("inert") || p.getAttribute("aria-hidden") === "true" || p.hasAttribute("data-tv-hide")) return { ok: false, pinned: null };
    const cs = getComputedStyle(p);
    if (cs.visibility === "hidden" || cs.display === "none") return { ok: false, pinned: null };
    if (!pinned && (cs.position === "fixed" || cs.position === "sticky")) pinned = p;
  }
  return { ok: true, pinned };
}
interface Stop { el: Element; pinned: Element | null }
/** everything that can be pressed, in `root` and the open shadow roots under it */
function pressables(root: ParentNode, out: Stop[] = []): Stop[] {
  for (const el of root.querySelectorAll(FOCUSABLE)) { const l = look(el); if (l.ok) out.push({ el, pinned: l.pinned }); }
  for (const el of root.querySelectorAll("*")) if (el.shadowRoot) pressables(el.shadowRoot, out);
  return out;
}
/** where the arrows may go: inside an open dialog while one is open, else the whole page */
function scope(from: Element | null): ParentNode {
  for (let p = from; p; p = up(p)) if (p.matches('dialog[open], [aria-modal="true"], [data-tv-scope]')) return p;
  return document.querySelector('dialog[open], [aria-modal="true"]') ?? document;
}

/** does the focused thing keep this arrow for itself */
function keeps(el: Element, dir: Dir): boolean {
  const across = dir === "left" || dir === "right";
  if (el instanceof HTMLInputElement) {
    if (el.type === "range") return across;
    if (["checkbox", "radio", "button", "submit", "reset", "file", "color"].includes(el.type)) return false;
    return across && el.value !== "";                       // a field with words in it keeps the caret's keys
  }
  if (el instanceof HTMLTextAreaElement) return el.value !== "";
  if ((el as HTMLElement).isContentEditable) return true;
  for (let p: Element | null = el; p; p = up(p)) {
    if (p.hasAttribute("data-tv-keys")) return true;
    const role = p.getAttribute("role");
    if (role === "slider" || role === "spinbutton" || role === "scrollbar") return p.getAttribute("aria-orientation") === "vertical" ? !across : across;
    if (role && ARROW_ROLES.has(role)) return true;
  }
  return false;
}

/** focus a thing the way the remote does: it is brought into view, and the ring is drawn */
function take(el: Element) {
  (el as HTMLElement).focus({ preventScroll: true });
  el.scrollIntoView({ block: "nearest", inline: "nearest" });
}

/**
 * Move focus one step that way. Says whether anything moved.
 *
 * A page has parts that are pinned to the screen (a header, a footer, a drawer) and the flow that scrolls under them.
 * A pinned part is always near on the screen, so by distance alone the arrows would leave the page's content for the
 * footer at the first press. So a step stays in the part it is in while that part has something that way; the flow is
 * walked (and scrolled, a step at a time, where the next thing is more than a screen off or there is none) to its
 * end before the arrows leave it; and only then does a step cross to another part.
 */
export function tvMove(dir: Dir): boolean {
  const from = active(), view = innerHeight, r0 = from?.getBoundingClientRect();
  // reading on has scrolled the focused thing off the screen: the next step is taken from the screen's own edge, so
  // focus comes to what the reader is looking at and never back to what they passed
  const gone = !!r0 && (r0.bottom < 0 || r0.top > view) && (dir === "up" || dir === "down");
  const box: Box = !r0 ? { left: 0, top: 0, right: 0, bottom: 0 } : gone ? { left: r0.left, right: r0.right, top: dir === "down" ? 0 : view, bottom: dir === "down" ? 0 : view } : r0;
  const all = pressables(scope(from)).filter((s) => s.el !== from), here = from ? look(from).pinned : null;
  const nearest = (stops: Stop[]) => { const i = pickNext(box, stops.map((s) => s.el.getBoundingClientRect()), dir); return i < 0 ? null : stops[i].el; };
  let next = nearest(all.filter((s) => s.pinned === here));
  if (!here && (dir === "up" || dir === "down")) {
    const r = next?.getBoundingClientRect();
    const far = !r || (dir === "down" ? r.top > view * 1.2 : r.bottom < -view * 0.2);
    const room = dir === "down" ? document.documentElement.scrollHeight - view - scrollY > 2 : scrollY > 2;
    if (far && room) { scrollBy({ top: (dir === "down" ? 1 : -1) * view * 0.6 }); return true; }
  }
  // across to another part: up and down to whatever is nearest; left and right only to something level with where
  // focus is (a rail beside the page), never from a footer's end up to the header
  const level = (s: Stop) => { const r = s.el.getBoundingClientRect(); return r.bottom > box.top && r.top < box.bottom; };
  next ??= nearest(all.filter((s) => s.pinned !== here && (dir === "up" || dir === "down" || level(s))));
  if (!next) return false;
  take(next);
  return true;
}

/** give the page a focus when it has none (a new page, a first load): the first control of the page's own content */
export function tvFocus(): boolean {
  if (!isTV() || active()) return false;
  const main = document.querySelector("main") ?? document, first = pressables(main).find((s) => { const r = s.el.getBoundingClientRect(); return !s.pinned && r.bottom > 0 && r.top < innerHeight; })?.el;
  if (!first) return false;
  (first as HTMLElement).focus({ preventScroll: true });
  return true;
}

function onKey(e: KeyboardEvent) {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const media = MEDIA[e.keyCode] ?? (MEDIA_KEYS.has(e.key) && e.isTrusted ? e.key : null);
  if (media) { e.preventDefault(); dispatchEvent(new CustomEvent("tv-key", { detail: media })); return; }
  if (BACK.has(e.keyCode) || e.key === "GoBack" || e.key === "BrowserBack") {
    e.preventDefault();
    // what is open closes first, as Escape would close it; else back a page
    const open = document.querySelector('dialog[open], [aria-modal="true"], [data-tv-scope]');
    if (open) (active() ?? open).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, composed: true, cancelable: true }));
    else history.back();
    return;
  }
  const dir = DIRS[e.key], el = active();
  if (dir) {
    if (el && keeps(el, dir)) return;
    // ours: the component under focus does not also act on it (a slider that takes every arrow would hold focus for ever)
    e.preventDefault(); e.stopPropagation();
    tvMove(dir);
    return;
  }
  // Select on something that is pressable only by script
  if (e.key === "Enter" && el && !el.matches("a[href], button, input, select, textarea, summary") && !(el as HTMLElement).isContentEditable && !keeps(el, "down")) { e.preventDefault(); (el as HTMLElement).click(); }
}

let started = false;
/** the remote's keys, once: the header calls this in every app. Nothing happens off a TV. */
export function startTV() {
  if (!isTV() || started) return;
  started = true;
  addEventListener("keydown", onKey, true);   // first, before any component: the remote's arrows are the page's unless a component is said to keep them
  // a page that draws its content after its data: look again for a while
  let tries = 0;
  const seek = () => { if (!tvFocus() && !active() && tries++ < 20) setTimeout(seek, 250); };
  seek();
}
