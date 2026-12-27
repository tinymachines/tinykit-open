// A Markdown document as a page: rendered with marked (an optional peer of the kit: an app that uses this installs
// marked), its headings given ids so the document's own anchors work, its tables wrapped to scroll in their own box
// as the kit's table.data (a long table never pushes a phone sideways), its links routed: `link(href)` may say a page
// of this app ({ page }, opened in place) or another address ({ url }); without it, a link to this site opens in
// place and the rest as written. The Markdown must be the app's own (read at build time, from its repository): it is
// set as HTML, so nothing a visitor types may reach it. From an app's docs pages, so an app's notes keep their
// tables and code. A fenced block marked `feynman` is a Feynman diagram in the text of widgets/feynman.js: it is
// drawn in place by <tc-feynman>, which is loaded only when a note has one.
//
// Headings (lib/headids): `## Tiles {#tiles}` has the id written on it; any other has the kit's, and beside it the
// one that keeps every letter, so Japanese headings have an address too.
//
// `math`: $inline$ and $$display$$ TeX (and a ```math block) set as mathematics by
// Temml, which the kit carries itself, loaded only when a page has a formula: MathML in the kit's IBM Plex Math
// (lib/mdmath.ts). A dollar amount stays text; a formula that does not parse shows its TeX, marked.
//
// `safe` (for components/MarkdownEditor's preview): Markdown a reader typed. Its HTML is shown as text, a
// link goes only to an http, https or mailto address, one in this site or a #place (else its words alone), and a
// picture only from this site (else its alt words): nothing in it can run, load from another host or leave the page
// in an unexpected way.
import { useEffect, useMemo, useRef } from "react";
import { Marked, marked } from "marked";
import { linkTo } from "../lib/insite";
import { mathExtension, typeset } from "../lib/mdmath";
import { SAFE, dataMarked, safeMarked } from "../lib/safemd";
import { WRITTEN, headIds } from "../lib/headids";
import { navigate, served } from "../lib/router";

let math: { plain: Marked; safe: Marked } | null = null;
/** marked with the mathematics extension, plain and safe, made the first time a page asks */
const withMath = () => (math ??= { plain: new Marked({ gfm: true }, mathExtension), safe: new Marked(SAFE, mathExtension) });

/** each heading's address (lib/headids): the id written on it, or the kit's, with the other rule's beside it as
 *  an empty span, so a link by either lands on the heading */
function address(el: HTMLElement) {
  for (const x of el.querySelectorAll("[data-head-also]")) x.remove();   // the effect may run again over the same document
  const hs = [...el.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6")];
  for (const h of hs) {
    const said = WRITTEN.exec(h.textContent ?? "")?.[1];
    if (!said) continue;
    const words = document.createTreeWalker(h, NodeFilter.SHOW_TEXT); let last: Node | null = null;
    while (words.nextNode()) last = words.currentNode;
    if (last && WRITTEN.test(last.nodeValue ?? "")) { last.nodeValue = last.nodeValue!.replace(WRITTEN, ""); h.dataset.said = said; }
  }
  headIds(hs.map((h) => ({ level: Number(h.tagName[1]), text: h.textContent ?? "", said: h.dataset.said }))).forEach(({ id, also }, i) => {
    const h = hs[i]!;
    if (id) h.id = id;
    if (also) { const s = document.createElement("span"); s.id = also; s.dataset.headAlso = ""; h.prepend(s); }
  });
}

/** a flow diagram's frame in a note: it scrolls sideways where the screen is narrower than the drawing */
const FLOW_CSS = ".flow-figure { overflow-x: auto; margin: 1rem 0; } .flow-figure svg { height: auto; display: block; } .flow-figure .problems { color: var(--alert); }";
/** the least a flow diagram is drawn at, of its own size: its 16 px names at about 10 */
export const FLOW_LEAST = 0.6;

export function Markdown({ md, link, className, safe = false, math: tex = false, fromData = false, outside }: { md: string; link?: (href: string) => { page?: string; url?: string }; className?: string;
  /** the Markdown is a value from data: its links only to this site, or to an https address of one of
   *  `outside`'s hosts; any other is its words */
  fromData?: boolean;
  /** the hosts a link in Markdown from data may point to, each written whole (lib/outsidehost) */
  outside?: string[];
  /** Markdown a reader typed: its HTML as text, links and pictures held to safe addresses */
  safe?: boolean;
  /** $TeX$ and $$TeX$$ set as mathematics */
  math?: boolean }) {
  const html = useMemo(() => {
    const m: Marked = fromData ? dataMarked(outside, tex) : tex ? (safe ? withMath().safe : withMath().plain) : safe ? safeMarked : (marked as unknown as Marked);
    return m.parse(md, { async: false, gfm: true }) as string;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the hosts by what they say
  }, [md, safe, tex, fromData, (outside ?? []).join(" ")]);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    address(el);
    for (const t of el.querySelectorAll("table")) {
      t.classList.add("data");
      if (!t.parentElement?.classList.contains("scroll")) { const w = document.createElement("div"); w.className = "scroll"; t.replaceWith(w); w.appendChild(t); }
    }
    const drawn = [...el.querySelectorAll<HTMLElement>("pre > code.language-feynman")];
    if (drawn.length) {
      void import("../widgets/tc-feynman.js");
      for (const code of drawn) { const d = document.createElement("tc-feynman"); d.textContent = code.textContent ?? ""; code.parentElement!.replaceWith(d); }
    }
    // a fenced block marked `flow` is a flow diagram in the text of widgets/flow-diagram.js, drawn in place
    const flows = [...el.querySelectorAll<HTMLElement>("pre > code.language-flow")];
    if (flows.length) void import("../widgets/flow-diagram.js").then(({ read, CSS }) => {
      if (!document.querySelector("style[data-kit-flow]")) { const st = document.createElement("style"); st.dataset.kitFlow = ""; st.textContent = `${CSS}\n${FLOW_CSS}`; document.head.appendChild(st); }
      for (const code of flows) {
        if (!code.isConnected) continue;
        const r = read(code.textContent ?? ""), fig = document.createElement("figure");
        fig.className = "flow-figure"; fig.dataset.k = "flow";
        fig.dataset.boxes = String(r.flow.boxes.length); fig.dataset.arrows = String(r.flow.arrows.length);
        if (r.ok) {
          // as wide as the column, up to its own size; never below FLOW_LEAST of it, so its words stay readable: past that a
          // narrow screen scrolls it sideways, by touch or by keys (at its own size it scrolled even on a desktop's column, and
          // a phone saw only its left side)
          fig.innerHTML = r.svg; fig.tabIndex = 0; fig.setAttribute("role", "group"); fig.setAttribute("aria-label", r.flow.name || "A flow diagram");
          const svg = fig.querySelector("svg"), w = Number(svg?.getAttribute("viewBox")?.split(/\s+/)[2]);
          if (svg && w) { svg.style.width = "100%"; svg.style.maxWidth = `${w}px`; svg.style.minWidth = `${Math.round(w * FLOW_LEAST)}px`; }
        } else {
          const ul = document.createElement("ul"); ul.className = "problems";
          for (const x of r.problems) { const li = document.createElement("li"); li.textContent = x; ul.appendChild(li); }
          fig.append(code.parentElement!.cloneNode(true), ul);
        }
        code.parentElement!.replaceWith(fig);
      }
    });
    for (const a of el.querySelectorAll<HTMLAnchorElement>("a[href]")) {
      const href = a.getAttribute("href") ?? "";
      // in a page file's prose, a link that is the whole of its paragraph or its list item stands alone on its line, and
      // Markdown has no class to give it: it is marked, and styles/base.css makes it 44 px tall (the link rule)
      const box = a.parentElement;
      if (box && /^(P|LI)$/.test(box.tagName) && box.children.length === 1 && box.textContent?.trim() === a.textContent?.trim() && a.textContent?.trim() && el.closest(".pg-stack")) a.dataset.alone = "";
      // lib/insite: an address a browser would read another way than it is written is no link, only words
      const to = linkTo(href, link);
      if (!to) { a.removeAttribute("href"); continue; }
      if (to.page) {
        a.setAttribute("href", to.page);
        a.addEventListener("click", (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0 || served(to.page!)) return; e.preventDefault(); navigate(to.page!); });
      } else if (to.url) a.setAttribute("href", to.url);
    }
    if (tex) void typeset(el).catch((e: unknown) => console.error("kit: the mathematics was not set", e));
    if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
  }, [html, link, tex]);
  return <div className={`md${className ? ` ${className}` : ""}`} ref={ref} data-k="markdown" dangerouslySetInnerHTML={{ __html: html }} />;
}
