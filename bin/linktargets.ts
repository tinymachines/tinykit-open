// The link rule (K1b; docs/buttons.md "Links"), as kit check holds it (bin/outside.ts):
//
//   - A link ALONE ON ITS LINE is a target: a press lands on it over 44 px of height or more. A record's title, a
//     table cell's link, a row of links with nothing but marks between them, a link that is the whole of its paragraph
//     or list item.
//   - A link IN RUNNING TEXT is exempt: one with words beside it on its own line (a sentence, a breadcrumb that ends
//     in the page's name). Its height is the line's, as WCAG 2.5.8 allows for a target in a sentence.
//   - A link that is a button (.btn, role="button") is held by the button rule, 44 by 44, and not counted here.
//
// v0.3.265 (K1d, from QA) changed what is measured, and how:
//
//   - WHERE A PRESS LANDS, not the link's box. Padding on an inline link makes its box taller without making room for
//     it, so the box can lie under its neighbours: a box of 45 px took a press over 36 to 40. The height here is the
//     run of points, up and down from the middle of the link's words, where the browser says a press lands on the link
//     (elementFromPoint), the least of three places across it.
//   - "WORDS BESIDE IT" ARE WORDS ON ITS OWN LINE, by where they are drawn: letters outside any link or button whose
//     line is the link's line. A link alone after a line break, or alone in a column of a grid, has none (they were
//     counted as in running text). A link that is a block of its own (a card, a grid's or a flex row's item) is alone.
//   - A PRESS IN A LINK'S BOX LANDS ON NO OTHER LINK (`stray`), and A LINK'S BOX STAYS IN ITS ROW (`out`: a table
//     cell, a list item). Room made past the row's edge lay over the next row's link and made the table's wrapper
//     scroll 3 px down, which took the first turn of a wheel (`wraps`).
//
// v0.3.267, the rules:
//
//   - A BREADCRUMB'S LINKS GET NO EXEMPTION. A link in a breadcrumb (in a `nav`, or in `.crumbs`) is a target whatever
//     words stand beside it: the page's own name at the end of the trail does not make its links running text.
//   - A LINK ALONE IS 24 PX WIDE OR MORE (`narrow`): WCAG 2.5.8's least target, for a link of one letter or one digit.
//   - AN APP'S OWN SHORT LINKS FAIL THE CHECK FROM THE NEXT RELEASE (`OWN_LINKS_FAIL_FROM`). In this one they are still
//     a note, which says so.
//
// `linkTargets` runs in the page (page.evaluate), so it stands alone: nothing outside it is in reach there.

/** a target's height, px */
export const LINK_MIN = 44;
/** the least width of a link alone on its line (WCAG 2.5.8's 24 px; ruled) */
export const LINK_MIN_WIDE = 24;
/** The kit release from which a short link in an app's own markup fails the check. Before it, such a link is a note that names this release. */
export const OWN_LINKS_FAIL_FROM = "0.3.268";
/** whether a kit of this version fails an app's own short links: its version is `from` or later */
export function ownLinksFail(version: string, from = OWN_LINKS_FAIL_FROM): boolean {
  const n = (v: string) => v.split(".").map((x) => parseInt(x, 10) || 0);
  const [a, b] = [n(version), n(from)];
  for (let i = 0; i < 3; i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  return true;
}
/** the kit's own parts whose links it sizes itself: one of these under the rule fails the check */
export const KIT_LINK_PARTS = ".records li:not(:has(> a ~ a, > * a)) > a:not([class]), table.data td > a:only-child:not([class]), a.standalone, .crumbs a, .tc-head a, .tc-foot a, .geo-pop a, .graph-panel a, a.card, a.pic-card";

export interface LinkFound { name: string; kit: boolean }
export interface LinkTargets {
  /** links alone on their line */
  alone: number;
  /** links with words beside them on their line: not held */
  inText: number;
  /** links alone that were measured (`alone`, less any past `most`) */
  measured: number;
  /** alone, and a press lands on it over less than the least height: its width, the height a press lands over, its box's height */
  small: (LinkFound & { w: number; h: number; box: number })[];
  /** alone, and presses inside its box land on another link or control: how many of the points tried */
  stray: (LinkFound & { n: number; of: number; on: string })[];
  /** alone, in a table cell or a list item, and its box reaches out of it by so many px */
  out: (LinkFound & { by: number })[];
  /** a box that scrolls sideways (.scroll) and, by a few px, down as well */
  wraps: { name: string; by: number }[];
  /** alone, tall enough, and under the least width: its width */
  narrow: (LinkFound & { w: number })[];
}

export function linkTargets(kitParts: string, min = 44, minWide = 24, most = 600): LinkTargets {
  const zoom = Number(getComputedStyle(document.documentElement).zoom) || 1;
  const out: LinkTargets = { alone: 0, inText: 0, measured: 0, small: [], stray: [], out: [], wraps: [], narrow: [] };
  const shown = (c: Element) => { const s = getComputedStyle(c); return s.display !== "none" && s.visibility !== "hidden" && !(c instanceof HTMLElement && c.hidden); };
  const inline = (e: Element) => /^(inline|contents)/.test(getComputedStyle(e).display);
  const CONTROL = 'a[href], button, [role="button"], input, select, textarea, summary';
  /** where the words of a block are drawn: a box for each run of two letters or more that no link or control holds */
  const drawn = new Map<Element, DOMRect[]>();
  const wordsOf = (block: Element): DOMRect[] => {
    const had = drawn.get(block);
    if (had) return had;
    const rects: DOMRect[] = [];
    const walk = (n: Node) => {
      for (const c of [...n.childNodes]) {
        if (c.nodeType === 3) {
          const text = c.textContent ?? "";
          for (const m of text.matchAll(/\p{L}{2,}/gu)) {
            const r = document.createRange(); r.setStart(c, m.index); r.setEnd(c, m.index + m[0].length);
            for (const box of [...r.getClientRects()]) if (box.width > 0 && box.height > 0) rects.push(box);
          }
          continue;
        }
        if (!(c instanceof Element) || c.matches(`${CONTROL}, svg, img, script, style`)) continue;
        if (!shown(c) || !inline(c)) continue;   // nothing, or a block of its own: other lines
        walk(c);
      }
    };
    walk(block);
    drawn.set(block, rects);
    return rects;
  };
  /** where a link's own words are drawn, a box a line (its padding is not in them) */
  const linesOf = (a: Element): DOMRect[] => {
    const r = document.createRange(); r.selectNodeContents(a);
    const boxes = [...r.getClientRects()].filter((b) => b.width > 0 && b.height > 0);
    return boxes.length ? boxes : [...a.getClientRects()];
  };
  const nameOf = (a: Element) => {
    const said = (a.getAttribute("aria-label") || a.textContent || "").trim().replace(/\s+/g, " ").slice(0, 24);
    const where = (a.className || (a.parentElement?.className ? `${a.parentElement.tagName.toLowerCase()}.${String(a.parentElement.className).trim().split(/\s+/)[0]}` : a.parentElement?.tagName.toLowerCase()) || "a").toString().trim().split(/\s+/).slice(0, 2).join(".");
    return `${where} "${said}"`;
  };
  const sx = scrollX, sy = scrollY;
  // a closed <details> keeps its contents laid out at no size in Chrome since 2025 (::details-content), so a link in
  // one has a box a press lands on over 0 px: it is measured when the details are open, not before
  for (const a of [...document.querySelectorAll<HTMLAnchorElement>("a[href]")]) {
    if (!a.getClientRects().length || getComputedStyle(a).visibility === "hidden") continue;
    if (a.matches('.btn, [role="button"]') || a.closest('[hidden], dialog:not([open]), details:not([open]) > :not(summary), [aria-hidden="true"], [inert], .src-chip, .kfiles, .maplibregl-ctrl, .maplibregl-map')) continue;
    let block: Element = a.parentElement ?? a;
    while (block.parentElement && inline(block)) block = block.parentElement;
    // a link that is a block of its own (a card, a grid's or a flex row's item) has its lines to itself
    let beside = false;
    if (/^inline/.test(getComputedStyle(a).display)) {
      const mine = linesOf(a);
      beside = wordsOf(block).some((w) => mine.some((l) => Math.min(w.bottom, l.bottom) - Math.max(w.top, l.top) > Math.min(w.height, l.height) / 2));
    }
    // a breadcrumb's links get no exemption (ruled): the words of the trail do not make them running text
    if (beside && !a.closest("nav, .crumbs")) { out.inText++; continue; }
    out.alone++;
    if (out.measured >= most) continue;
    out.measured++;
    a.scrollIntoView({ block: "center", inline: "center" });
    const box = a.getBoundingClientRect(), first = linesOf(a)[0]!, kit = a.matches(kitParts), name = nameOf(a);
    // a press: up and down from the middle of the link's first line of words, at three places across it
    const mid = (first.top + first.bottom) / 2;
    const lands = (x: number, y: number): "link" | "other" | "nothing" => {
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return "nothing";
      const e = document.elementFromPoint(x, y);
      return e && a.contains(e) ? "link" : e?.closest(CONTROL) ? "other" : "nothing";
    };
    let press = Infinity, strays = 0, tried = 0, on = "";
    for (const f of [0.25, 0.5, 0.75]) {
      const x = first.left + first.width * f;
      let run = lands(x, mid) === "link" ? 1 : 0;
      if (run) { for (let y = mid - 1; y > mid - 200 && lands(x, y) === "link"; y--) run++; for (let y = mid + 1; y < mid + 200 && lands(x, y) === "link"; y++) run++; }
      press = Math.min(press, run);
      // (not the box's first and last px: where two boxes share an edge, the browser gives that px to one of them)
      for (let y = Math.ceil(box.top) + 1; y < Math.floor(box.bottom) - 1; y++) {
        tried++;
        if (lands(x, y) !== "other") continue;
        strays++;
        if (!on) { const e = document.elementFromPoint(x, y)?.closest(CONTROL); on = e ? (e.getAttribute("aria-label") || e.textContent || e.tagName).trim().replace(/\s+/g, " ").slice(0, 24) : ""; }
      }
    }
    const w = box.width / zoom, h = press / zoom;
    if (h < min - 0.5) out.small.push({ name, kit, w: Math.round(w), h: Math.round(h), box: Math.round(box.height / zoom) });
    else if (w < minWide - 0.5) out.narrow.push({ name, kit, w: Math.round(w) });
    if (strays) out.stray.push({ name, kit, n: strays, of: tried, on });
    const row = a.closest("td, li");
    if (row) { const r = row.getBoundingClientRect(), by = Math.max(r.top - box.top, box.bottom - r.bottom); if (by > 0.5) out.out.push({ name, kit, by: Math.round(by / zoom * 10) / 10 }); }
  }
  scrollTo(sx, sy);
  // the kit's sideways scroller holds a table: it must not also scroll a few px down (what sticks out of the last row)
  for (const s of [...document.querySelectorAll<HTMLElement>(".scroll")]) {
    if (!s.getClientRects().length || !/auto|scroll/.test(getComputedStyle(s).overflowY)) continue;
    const by = s.scrollHeight - s.clientHeight;
    if (by >= 1 && by < min) out.wraps.push({ name: `${(s.className || "div").toString().trim().split(/\s+/).slice(0, 2).join(".")} over ${s.firstElementChild ? (s.firstElementChild.className || s.firstElementChild.tagName).toString().trim().split(/\s+/).slice(0, 2).join(".").toLowerCase() : "nothing"}`, by });
  }
  return out;
}
