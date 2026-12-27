// <tc-feynman>: a Feynman diagram from text. Plain JavaScript, no framework: it works in the app, a
// kiosk or a bare page. The text is the element's own, in the syntax of widgets/feynman.js:
//
//   <tc-feynman>
//   Beta decay
//   d       in -> a
//   u       a -> out
//   W-      a -> b
//   e       b -> out
//   ~nu_e   b -> out
//   </tc-feynman>
//
//   <tc-feynman starter="beta-decay"></tc-feynman>     one of the seven starter diagrams (widgets/feynman-sm.js)
//   <tc-feynman gallery></tc-feynman>                  the seven, with a control to choose between them
//
// A line in or out may carry a label after its ends ("e a -> out 2"): labelled lines are set in their labels' order,
// so two swapped labels draw the crossed picture.
//
// It draws the diagram, says how many vertices and loops it has, shows the amplitude's skeleton, and when the
// diagram breaks a rule of the Standard Model says which rule and at which vertex, with that vertex ringed.
// `.source` sets the text from a script; `.result` is the last reading. Each time it draws it fires `tc-feynman`,
// whose detail is { ok, name, problems, order, loops, amplitude: { tex, text }, cells, diagram }: `cells` are the
// pairs of particles the diagram uses, for a page that lights them on a chart.
import { read, CSS, withSubscripts } from "./feynman.js";
import { SM, STARTERS } from "./feynman-sm.js";
import { t, onLang } from "../lib/copy.ts";

const css = `
/* the picture names its own faces (IBM Plex, feynman.js's CSS); the words around it take the page's family, so they
   read like the rest of the page they sit in */
:host { display: block; max-width: 560px; color: var(--ink, #111); font-family: inherit; }
/* one column no wider than the widget (minmax(0, 1fr)): a grid's column is otherwise as wide as its widest part, and
   the chooser's longest name made the picture 372px wide in a 286px place, off a phone's edge */
figure { margin: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
/* a part that is not wanted is gone: the display each part sets below would otherwise outrank the hidden attribute (a
   legal diagram showed the empty box of its problems, and a single diagram an empty chooser) */
[hidden] { display: none !important; }
.draw { border: 1px solid var(--line, #ccd); border-radius: 10px; background: var(--sheet, #fff); padding: 6px; min-height: 60px; }
figcaption { display: flex; flex-wrap: wrap; gap: 2px 12px; align-items: baseline; }
.name { font-weight: 700; font-size: 18px; line-height: 1.3; }
.facts { font-weight: 600; font-size: 16px; line-height: 1.3; color: var(--ink2, #333); }
.amp { margin: 0; display: grid; gap: 2px; }
.amp-k { font-weight: 600; font-size: 14px; line-height: 1.3; letter-spacing: .04em; text-transform: uppercase; color: var(--ink2, #333); }
.amp-v { font: 16px/1.5 var(--mono, ui-monospace, monospace); overflow-wrap: anywhere; }
.amp small { font-size: 15px; line-height: 1.4; color: var(--ink2, #333); }
.problems { margin: 0; padding: 10px 12px 10px 30px; border: 2px solid var(--alert, #b3261e); border-radius: 10px; font-size: 16px; line-height: 1.45; display: grid; gap: 4px; }
.pick { display: grid; gap: 4px; font-weight: 600; font-size: 16px; line-height: 1.3; }
select { min-height: 46px; padding: 6px 10px; border-radius: 10px; border: 2px solid var(--line, #ccd); background: var(--sheet, #fff); color: var(--ink, #111); font-weight: 600; font-size: 16px; font-family: inherit; max-width: 100%; }
select:focus-visible { outline: 3px solid var(--c3, #e0a800); outline-offset: 2px; }
${CSS}`;

class TcFeynman extends HTMLElement {
  static observedAttributes = ["starter", "gallery"];
  #source = null; #picked = null; #offLang = null; #watch = null; #result = null; #theory = SM;
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${css}</style>
      <figure part="figure">
        <label class="pick" hidden><span></span><select></select></label>
        <div class="draw" part="drawing"></div>
        <figcaption><span class="name"></span><span class="facts"></span></figcaption>
        <p class="amp" hidden><span class="amp-k"></span><span class="amp-v"></span><small></small></p>
        <ul class="problems" role="status" hidden></ul>
      </figure>`;
    root.querySelector("select").addEventListener("change", (e) => { this.#picked = e.target.value; this.#draw(); });
  }
  /** the diagram's text; set it to draw another */
  get source() { return this.#text(); }
  set source(v) { this.#source = v == null ? null : String(v); this.#draw(); }
  /** the particles and vertices it is checked against; the Standard Model unless set */
  get theory() { return this.#theory; }
  set theory(v) { this.#theory = v ?? SM; this.#draw(); }
  /** the last reading: what the `tc-feynman` event carried */
  get result() { return this.#result; }

  connectedCallback() {
    this.#offLang = onLang(() => this.#draw());
    // the element's own text may arrive after it is attached (a parser still at work, a framework's render)
    this.#watch = new MutationObserver(() => { if (this.#source === null) this.#draw(); });
    this.#watch.observe(this, { childList: true, characterData: true, subtree: true });
    this.#draw();
  }
  disconnectedCallback() { this.#offLang?.(); this.#offLang = null; this.#watch?.disconnect(); this.#watch = null; }
  attributeChangedCallback() { if (this.isConnected) this.#draw(); }

  #text() {
    if (this.#source !== null) return this.#source;
    const id = this.hasAttribute("gallery") ? this.#picked ?? this.getAttribute("starter") ?? STARTERS[0].id : this.getAttribute("starter");
    if (id) return (STARTERS.find((s) => s.id === id) ?? STARTERS[0]).text;
    return this.textContent ?? "";
  }
  #draw() {
    const root = this.shadowRoot, $ = (s) => root.querySelector(s);
    const gallery = this.hasAttribute("gallery") && this.#source === null;
    const pick = $(".pick"), sel = $("select");
    pick.hidden = !gallery;
    if (gallery) {
      $(".pick span").textContent = t("kit.w.feynman.choose");
      const now = this.#picked ?? this.getAttribute("starter") ?? STARTERS[0].id;
      sel.replaceChildren(...STARTERS.map((s, i) => Object.assign(document.createElement("option"), { value: s.id, textContent: `${i + 1}. ${t(`kit.w.feynman.starter.${s.id}`)}`, selected: s.id === now })));
    }
    const starter = this.#source === null ? (this.hasAttribute("gallery") ? this.#picked ?? this.getAttribute("starter") ?? STARTERS[0].id : this.getAttribute("starter")) : null;
    const text = this.#text();
    if (!text.trim() && !starter) { $(".draw").innerHTML = ""; $(".name").textContent = ""; $(".facts").textContent = ""; $(".amp").hidden = true; $(".problems").hidden = true; return; }
    // a starter's name is the kit's own words, in the reader's language; a diagram's own name is its author's
    const name = starter && STARTERS.some((s) => s.id === starter) ? t(`kit.w.feynman.starter.${starter}`) : null;
    const r = read(text, this.#theory);
    const shown = name ?? r.name;
    const facts = r.diagram.lines.length ? `${t("kit.w.feynman.vertices", { n: r.order })}, ${r.loops ? t("kit.w.feynman.loops", { n: r.loops }) : t("kit.w.feynman.tree")}` : "";
    $(".draw").innerHTML = r.svg;
    $(".draw svg")?.setAttribute("aria-label", t("kit.w.feynman.picture", { name: shown || t("kit.w.feynman.unnamed"), facts }));
    $(".name").textContent = shown;
    $(".facts").textContent = facts;
    const amp = $(".amp");
    amp.hidden = !r.amplitude;
    if (r.amplitude) { $(".amp-k").textContent = t("kit.w.feynman.amplitude"); $(".amp-v").textContent = r.amplitude.text; amp.querySelector("small").textContent = t("kit.w.feynman.amplitudeNote"); }
    const list = $(".problems");
    list.hidden = r.ok;
    // the words for a failure are the kit's (in the reader's language); the reading keeps the English ones. A neutrino's
    // generation is set as a real subscript; the rest of the words are escaped
    list.replaceChildren(...r.problems.map((p) => Object.assign(document.createElement("li"), { innerHTML: withSubscripts(t(`kit.w.feynman.p.${p.code}`, p.data)) })));
    list.setAttribute("aria-label", t("kit.w.feynman.broken"));
    this.#result = { ok: r.ok, name: shown, problems: r.problems, order: r.order, loops: r.loops, amplitude: r.amplitude, cells: r.cells, diagram: r.diagram };
    this.dispatchEvent(new CustomEvent("tc-feynman", { bubbles: true, composed: true, detail: this.#result }));
  }
}
if (!customElements.get("tc-feynman")) customElements.define("tc-feynman", TcFeynman);
