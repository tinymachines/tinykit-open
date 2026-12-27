// The glossary helper on a page: a page's text read with a matcher (lib/glossary.ts), every term in it marked, and a
// press on one told to whoever shows its definition (components/Glossary). No framework: a root element, a matcher,
// and what to call.
//
// The page's own nodes are never changed. A term is marked with the browser's own highlight (the CSS Custom Highlight
// API: a range of text given a name, drawn by ::highlight(kit-glossary) in styles/chrome.css), so:
//   - turning it on or off moves nothing: no node is put in, split or wrapped, and no box changes its size;
//   - a page that React or a page file keeps up to date is safe: wrapping a word in an element of ours would break
//     the next update of the text it was cut from;
//   - a browser with no such highlight marks nothing, and the list of the page's terms still opens each definition.
// A press is told apart by asking the browser which character is under the pointer.
//
// What is never read (SKIP): code, links, buttons and whatever acts as one, form fields, headings, drawings, what is
// hidden, and anything inside data-glossary="off". A term parted by an element (half of it in bold) is not found:
// a text node is read by itself.
//
// Its cost: nothing until it is turned on. Then the text is read in slices of a few milliseconds each, so a long
// page never holds the reader's scroll; a text node read once is not read again until its words change; and when the
// page changes, only what changed is read.
import type { Entry, Hit, Matcher } from "./glossary";

/** the highlights' names: every term, and the one whose definition is open */
export const HIGHLIGHT = "kit-glossary", NOW = "kit-glossary-now";
/** what is never read, as a selector: an element that matches it, and everything in it */
export const SKIP = 'code, pre, kbd, samp, a, button, summary, label, input, textarea, select, option, h1, h2, h3, h4, h5, h6, svg, canvas, video, audio, iframe, script, style, noscript, template, nav, '
  + '[role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="heading"], [contenteditable]:not([contenteditable="false"]), [aria-hidden="true"], [hidden], [data-glossary="off"]';

/** a term the page has, and how many times */
export interface Found { id: string; term: string; count: number }
/** what a pass cost: text nodes read anew and kept, terms marked, the work in ms, the slices it was done in and the
 *  longest of them, and whether the browser draws the marks */
export interface Stats { read: number; nodes: number; hits: number; ms: number; slices: number; longest: number; marks: boolean }
/** a term pressed: what it means, the text it is, and where that is on the screen */
export interface Opened { entry: Entry; range: Range; rect: DOMRect }
export interface Watch {
  stop(): void;
  /** the page's terms, by name */
  found(): Found[];
  stats(): Stats;
  /** the first place a term is on the page brought into view and opened; false when it is nowhere */
  show(id: string): boolean;
  /** the term at a point of the screen, if one is drawn there */
  at(x: number, y: number): Opened | null;
}
type Registry = Map<string, Set<Range>> & { get(name: string): (Set<Range> & { add(r: Range): unknown; delete(r: Range): unknown }) | undefined };
interface HighlightWindow { CSS?: { highlights?: Registry }; Highlight?: new (...ranges: Range[]) => Set<Range> }

/** the browser's highlight of a name, made when it is first asked for; null where there are none */
function highlightOf(win: Window, name: string): Set<Range> | null {
  const w = win as unknown as HighlightWindow, all = w.CSS?.highlights;
  if (!all || typeof w.Highlight !== "function") return null;
  let h = all.get(name);
  if (!h) { h = new w.Highlight() as NonNullable<typeof h>; all.set(name, h); }
  return h;
}
/** The term whose definition is open, marked apart from the others (or none, with null). */
export function markNow(win: Window, range: Range | null): void {
  const h = highlightOf(win, NOW);
  if (!h) return;
  h.clear();
  if (range) h.add(range);
}

interface Kept { data: string; hits: Hit[]; ranges: Range[] }

/** Reads root's text with the matcher and keeps it read as the page changes. on.found is told after each pass; on.open
 *  when a term is pressed (or shown). skip: what is never read (SKIP); budget: the ms a slice may take (8). */
export function watchGlossary(root: Element, matcher: Matcher, on: { found?: (found: Found[], stats: Stats) => void; open?: (o: Opened) => void } = {}, opts: { skip?: string; budget?: number } = {}): Watch {
  const doc = root.ownerDocument, win = doc.defaultView!, skip = opts.skip ?? SKIP, budget = opts.budget ?? 8;
  const marks = highlightOf(win, HIGHLIGHT), kept = new Map<Text, Kept>(), now = () => win.performance.now();
  let stats: Stats = { read: 0, nodes: 0, hits: 0, ms: 0, slices: 0, longest: 0, marks: !!marks };
  let timer = 0, wait = 0, frame = 0, running = false, dirty = false, stopped = false;
  /** inside something that is never read (and that is inside root: root itself may be such a thing for a page around it) */
  const skipped = (el: Element | null) => { const s = el?.closest(skip); return !!s && s !== root && root.contains(s); };
  const walker = () => doc.createTreeWalker(root, 1 | 4, { acceptNode: (n) => (n.nodeType === 1 ? ((n as Element).matches(skip) ? 2 : 3) : 1) });   // elements and text; an element that is skipped is left with all in it
  const drop = (k: Kept) => { if (marks) for (const r of k.ranges) marks.delete(r); };
  const read = (text: Text, data: string): Kept => {
    const hits = data.length < 2 || !/\S/.test(data) ? [] : matcher.find(data);
    const ranges = hits.map((h) => { const r = doc.createRange(); r.setStart(text, h.start); r.setEnd(text, h.end); marks?.add(r); return r; });
    return { data, hits, ranges };
  };
  const found = (): Found[] => {
    const n = new Map<string, number>();
    for (const k of kept.values()) for (const h of k.hits) n.set(h.id, (n.get(h.id) ?? 0) + 1);
    return [...n].map(([id, count]) => ({ id, term: matcher.entry(id)?.term ?? id, count })).sort((a, b) => a.term.localeCompare(b.term, matcher.lang));
  };
  const pass = () => {
    if (stopped) return;
    running = true; dirty = false;
    const seen = new Set<Text>(), w = walker();
    let slices = 0, longest = 0, ms = 0, fresh = 0;
    const slice = () => {
      if (stopped) return;
      const t0 = now();
      let n: Node | null;
      while ((n = w.nextNode())) {
        const text = n as Text, k = kept.get(text);
        seen.add(text);
        if (!k || k.data !== text.data) { if (k) drop(k); kept.set(text, read(text, text.data)); fresh++; }
        if (now() - t0 >= budget) break;
      }
      const took = now() - t0;
      slices++; ms += took; longest = Math.max(longest, took);
      if (n) { timer = win.setTimeout(slice, 0); return; }
      // the pass is whole: a text node that is gone takes its marks with it
      for (const [text, k] of kept) if (!seen.has(text)) { drop(k); kept.delete(text); }
      running = false;
      let hits = 0;
      for (const k of kept.values()) hits += k.hits.length;
      stats = { read: fresh, nodes: kept.size, hits, ms: Math.round(ms * 10) / 10, slices, longest: Math.round(longest * 10) / 10, marks: !!marks };
      on.found?.(found(), stats);
      if (dirty) again();
    };
    slice();
  };
  const again = () => { win.clearTimeout(wait); wait = win.setTimeout(pass, 150); };
  const seer = new win.MutationObserver(() => { if (running) dirty = true; else again(); });
  seer.observe(root, { subtree: true, childList: true, characterData: true });

  /** the character of the page under a point, as the browser says it */
  const caret = (x: number, y: number): { node: Node; offset: number } | null => {
    const d = doc as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null; caretRangeFromPoint?: (x: number, y: number) => Range | null };
    if (d.caretPositionFromPoint) { const p = d.caretPositionFromPoint(x, y); return p ? { node: p.offsetNode, offset: p.offset } : null; }
    const r = d.caretRangeFromPoint?.(x, y);
    return r ? { node: r.startContainer, offset: r.startOffset } : null;
  };
  const opened = (h: Hit, range: Range): Opened | null => { const entry = matcher.entry(h.id); return entry ? { entry, range, rect: range.getBoundingClientRect() } : null; };
  const at = (x: number, y: number): Opened | null => {
    const c = caret(x, y), k = c && c.node.nodeType === 3 ? kept.get(c.node as Text) : undefined;
    if (!c || !k) return null;
    const i = k.hits.findIndex((h) => c.offset >= h.start && c.offset <= h.end);
    // the nearest character to a point may be far from it (a press in the room beside a line): the point is on the term
    if (i < 0 || ![...k.ranges[i]!.getClientRects()].some((b) => x >= b.left - 2 && x <= b.right + 2 && y >= b.top - 2 && y <= b.bottom + 2)) return null;
    return opened(k.hits[i]!, k.ranges[i]!);
  };
  const press = (e: Event) => {
    const m = e as MouseEvent, sel = win.getSelection();
    if (m.defaultPrevented || m.button !== 0 || m.metaKey || m.ctrlKey || m.shiftKey || m.altKey) return;
    if ((sel && !sel.isCollapsed) || skipped(m.target as Element | null)) return;   // choosing words is not a press, and a link's press is the link's
    const o = at(m.clientX, m.clientY);
    if (o) on.open?.(o);
  };
  // a pointer over a term is shown as one that can be pressed (where there is a pointer that hovers)
  const hovers = win.matchMedia?.("(hover: hover)").matches ?? false;
  const over = (e: Event) => {
    const m = e as PointerEvent;
    if (frame) return;
    frame = win.requestAnimationFrame(() => { frame = 0; if (!stopped) root.toggleAttribute("data-glossary-over", !skipped(m.target as Element | null) && !!at(m.clientX, m.clientY)); });
  };
  const out = () => root.removeAttribute("data-glossary-over");
  root.addEventListener("click", press);
  if (hovers) { root.addEventListener("pointermove", over); root.addEventListener("pointerleave", out); }
  pass();

  return {
    stop() {
      stopped = true;
      seer.disconnect();
      win.clearTimeout(timer); win.clearTimeout(wait);
      if (frame) win.cancelAnimationFrame(frame);
      root.removeEventListener("click", press); root.removeEventListener("pointermove", over); root.removeEventListener("pointerleave", out);
      out();
      for (const k of kept.values()) drop(k);
      kept.clear();
    },
    found,
    stats: () => stats,
    at,
    show(id) {
      // the first place on the page, in the page's order, that is drawn
      const w = walker();
      let first: Opened | null = null;
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const k = kept.get(n as Text), i = k ? k.hits.findIndex((h) => h.id === id) : -1;
        if (!k || i < 0) continue;
        const o = opened(k.hits[i]!, k.ranges[i]!);
        if (!o) continue;
        first ??= o;
        if (o.range.getClientRects().length) { first = o; break; }
      }
      if (!first) return false;
      (first.range.startContainer.parentElement as Element | null)?.scrollIntoView({ block: "center" });
      on.open?.({ ...first, rect: first.range.getBoundingClientRect() });
      return true;
    },
  };
}
