// <tc-reader>: a reading surface for long text, the engine of an app's Reader
// made a widget any app can use. Paper under a frontlight, the text cut into pages at line boundaries (the browser
// lays the whole text out as one tall column; every word is a span with an index, the line boxes are measured once
// per layout, and a page is a window onto the column), so no line is ever sliced and the place is kept by word
// across a resize or a change of text size. Plain JavaScript, no dependencies.
//
//   <tc-reader heading="A change goes live" kicker="Chapter 2" size="19" light="80" warm="45" style="--tc-reader-h: 70vh">
//     <p>…</p><p>…</p>
//     <button slot="actions" type="button">Note</button>       <!-- the app's own buttons in the passage popover -->
//   </tc-reader>
//
// Turning: swipe (the page follows the finger, the neighbour follows it; commit at 22% or a flick), a tap on the
// left or right third, arrow keys and space when it has focus. A long press on a word selects its sentence (never
// across a paragraph), with handles that adjust by word, and opens the popover: four colours to highlight it, the
// app's `actions`, Remove on a highlight. A tap on a highlighted word opens it again. Highlights are anchored to
// word indexes (s, e), so they survive re-flow. Night inverts the paper; `light` and `warm` are the frontlight.
//
// Attributes: heading, kicker, size (px, 15 to 27), light (0 to 100), warm (0 to 100), night (boolean).
// Properties: paragraphs (string[], read from the <p> children when not set), page (1-based, settable), pages,
// word (the first word on the page; set it to go there), words, highlights ([{id, s, e, color}], settable),
// selection ({s, e, text} or null); methods next(), prev(), go(word), highlight(color, {s, e}?), remove(id),
// text(s, e), clearSelection(). Events (bubbling): layout {pages, words}; page {page, pages, first, last, dir};
// leave {page, dwellMs, words}; select {s, e, text}; highlight {action: create | recolor | remove | open, id, s, e,
// color, text}; tap {page} for a tap in the middle third. CSS: --tc-reader-h (the height, 70vh), --tc-reader-font,
// --tc-reader-paper and --tc-reader-ink (the day colours; the paper's own by default, not the app's tokens).
import { t, onLang } from "../lib/copy.ts";

const COLORS = ["yellow", "pink", "blue", "green"];
const css = `
:host { --paper: var(--tc-reader-paper, #ECE9E1); --ink: var(--tc-reader-ink, #1F1D1A); --muted: #6E6960; --pencil: #A8392A; --line: #CFCAC0;
        --hl-yellow: #F2D35B; --hl-pink: #F0A6B8; --hl-blue: #9CCBE8; --hl-green: #A9D9A0;
        --bl: .8; --warm: .45; --fs: 19px; --pad-x: 24px; --pad-top: 18px; --pad-bottom: 48px;
        display: block; position: relative; height: var(--tc-reader-h, 70vh); min-height: 200px; overflow: hidden; background: var(--paper);
        color: var(--ink); font: var(--fs)/1.58 var(--tc-reader-font, Charter, "Iowan Old Style", "Bitstream Charter", Georgia, serif);
        user-select: none; -webkit-user-select: none; touch-action: pan-y; overscroll-behavior: contain; border-radius: 6px; outline: none; }
:host([night]) { --paper: #1B1A18; --ink: #D9D4CA; --muted: #8E887E; --line: #3A3733; --pencil: #EE8C76; }
:host(:focus-visible) { box-shadow: 0 0 0 3px var(--c3, #e0a800); }
/* paper grain: a tiny noise tile, multiplied in */
.grain { position: absolute; inset: 0; pointer-events: none; z-index: 5; opacity: .18; mix-blend-mode: multiply;
  background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .6 0'/></filter><rect width='120' height='120' filter='url(%23n)'/></svg>"); }
:host([night]) .grain { mix-blend-mode: screen; opacity: .08; }
/* the frontlight, painted into the page ground under the text, so the ink stays black */
.page { background:
  linear-gradient(rgb(40 36 30 / calc((1 - var(--bl)) * .38)), rgb(40 36 30 / calc((1 - var(--bl)) * .38))),
  radial-gradient(120% 90% at 50% 38%, rgb(255 255 255 / calc(var(--bl) * .7)) 0%, rgb(255 255 255 / calc(var(--bl) * .3)) 55%, rgb(255 255 255 / calc(var(--bl) * .08)) 100%),
  linear-gradient(rgb(255 210 140 / calc(var(--warm) * var(--bl) * .4)), rgb(255 210 140 / calc(var(--warm) * var(--bl) * .4))),
  var(--paper); }
:host([night]) .page { background:
  radial-gradient(120% 90% at 50% 38%, rgb(255 236 210 / calc(var(--bl) * .14)) 0%, rgb(255 236 210 / calc(var(--bl) * .05)) 60%, transparent 100%),
  linear-gradient(rgb(255 190 120 / calc(var(--warm) * var(--bl) * .08)), rgb(255 190 120 / calc(var(--warm) * var(--bl) * .08))),
  var(--paper); }
.stage { position: absolute; inset: 0; z-index: 2; }
.page { position: absolute; inset: 0; will-change: transform; overflow: hidden; }
.page.turning { transition: transform .32s cubic-bezier(.2,.7,.2,1); }
.page.hidden { visibility: hidden; }
.win { position: absolute; left: 0; right: 0; top: var(--pad-top); height: var(--h, 0px); overflow: hidden; }
.content { position: absolute; left: 0; right: 0; top: 0; padding: 0 var(--pad-x); transform: translateY(calc(-1 * var(--off, 0px))); }
.content h2 { font-weight: 500; font-size: 1.55em; line-height: 1.2; letter-spacing: -.01em; margin: .2em 0 .9em; }
.content h2 small { display: block; font-size: .5em; letter-spacing: .14em; text-transform: uppercase; color: var(--muted); margin-bottom: .9em; font-weight: 400; }
.content p { margin: 0; text-indent: 1.6em; hyphens: auto; -webkit-hyphens: auto; max-width: 38em; margin-inline: auto; }
.content h2 + p, .content p:first-child { text-indent: 0; }
.content p.b { margin-top: .9em; text-indent: 0; }
.w { border-radius: 2px; padding: .08em 0; margin: -.08em 0; }
.w[data-hl] { background: var(--hc); }
:host([night]) .w[data-hl] { background: color-mix(in srgb, var(--hc) 38%, transparent); }
.w.sel { background: color-mix(in srgb, var(--pencil) 28%, transparent); }
.w.pulse { animation: pulse 1.4s ease; }
@keyframes pulse { 0%, 30% { background: color-mix(in srgb, var(--pencil) 35%, transparent); } 100% { background: transparent; } }
.status { position: absolute; left: var(--pad-x); right: var(--pad-x); bottom: 14px; z-index: 8; font-size: 12px; color: var(--muted); letter-spacing: .04em;
          pointer-events: none; display: flex; align-items: center; gap: 12px; font-family: var(--sans, system-ui, sans-serif); }
.bar { flex: 1; height: 2px; background: var(--line); border-radius: 1px; overflow: hidden; }
.bar i { display: block; height: 100%; width: 0; background: var(--muted); transition: width .3s ease; }
.handle { position: absolute; width: 18px; height: 18px; border-radius: 50%; background: var(--pencil); border: 2px solid var(--paper); z-index: 9;
          transform: translate(-50%, -50%); touch-action: none; box-shadow: 0 1px 4px rgb(0 0 0 / .25); }
.pop { position: absolute; z-index: 10; left: 12px; max-width: calc(100% - 24px); background: var(--paper); border: 1px solid var(--line); border-radius: 12px;
       box-shadow: 0 8px 28px rgb(0 0 0 / .2); padding: 6px 8px; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.pop[hidden] { display: none; }
.pop .colors { display: flex; gap: 6px; }
/* a colour: a 44px target drawing a disc; the chosen one is ringed and dotted in ink, never colour alone */
.pop .sw { width: 40px; height: 44px; min-height: 44px; padding: 0; border: 0; background: none; display: grid; place-items: center; cursor: pointer; }
.pop .sw::before { content: ""; grid-area: 1 / 1; width: 28px; height: 28px; border-radius: 50%; background: var(--hc); border: 2px solid transparent; }
.pop .sw[aria-pressed="true"]::before { border-color: var(--ink); }
.pop .sw[aria-pressed="true"]::after { content: ""; grid-area: 1 / 1; width: 8px; height: 8px; border-radius: 50%; background: var(--ink); }
.pop button.rm, .pop ::slotted(button) { font: 600 14px/1 var(--sans, system-ui, sans-serif); color: var(--ink); background: none; border: 1px solid var(--line); border-radius: 8px; padding: 9px 12px; cursor: pointer; min-height: 44px; }
.pop button:focus-visible, .pop ::slotted(button:focus-visible) { outline: 3px solid var(--c3, #e0a800); outline-offset: 2px; }
.toast { position: absolute; left: 50%; bottom: 40px; transform: translateX(-50%); z-index: 11; background: var(--ink); color: var(--paper); font: 500 13px/1.3 var(--sans, system-ui, sans-serif);
         padding: 8px 14px; border-radius: 8px; opacity: 0; transition: opacity .2s; pointer-events: none; white-space: nowrap; }
.toast.on { opacity: .92; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); margin: 0; }
@media (prefers-reduced-motion: reduce) { .page.turning { transition: none; } .bar i { transition: none; } }
`;

const num = (v, lo, hi, dflt) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt; };

class TcReader extends HTMLElement {
  static observedAttributes = ["heading", "kicker", "size", "light", "warm"];
  #paras = null; #src = ""; #words = []; #pages = []; #page = 0; #hls = new Map(); #sel = null; #enteredAt = 0; #built = false;
  #a; #b; #ro; #mo; #rt = 0; #tt = 0; #offLang = null; #role = false;

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${css}</style><div class="grain"></div><div class="stage" part="stage">
      <div class="page a"><div class="win"><div class="content"></div></div></div>
      <div class="page b hidden"><div class="win"><div class="content"></div></div></div></div>
      <div class="status"><span class="where"></span><div class="bar"><i></i></div></div>
      <div class="pop" role="group" hidden><span class="colors"></span><slot name="actions"></slot><button class="rm" type="button" hidden></button></div>
      <div class="toast" role="status"></div><p class="sr" aria-live="polite"></p>`;
    this.#a = root.querySelector(".page.a"); this.#b = root.querySelector(".page.b");
    root.querySelector(".colors").innerHTML = COLORS.map((c) => `<button type="button" class="sw" data-c="${c}" style="--hc:var(--hl-${c})" aria-pressed="false"></button>`).join("");
    root.querySelector(".pop").addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b || !this.#sel) return;
      if (b.dataset.c) this.highlight(b.dataset.c);
      else if (b.classList.contains("rm")) { const id = this.#hlAt(this.#sel.s); if (id) this.remove(id); }
    });
    root.querySelector(".pop").addEventListener("pointerdown", (e) => e.stopPropagation());
    this.#bind();
  }

  connectedCallback() {
    if (!this.hasAttribute("tabindex")) this.tabIndex = 0;
    if (!this.hasAttribute("role")) { this.setAttribute("role", "region"); this.#role = true; }
    this.#relabel();
    this.#offLang = onLang(() => this.#relabel());
    this.#applyVars();
    this.#mo = new MutationObserver(() => { if (this.#paras === null && this.paragraphs.join("\n") !== this.#src) this.#rebuild(); });
    this.#mo.observe(this, { childList: true, characterData: true, subtree: true });
    this.#ro = new ResizeObserver(() => this.#relayoutSoon());
    this.#ro.observe(this);
    (document.fonts?.ready ?? Promise.resolve()).then(() => { if (this.isConnected) this.#rebuild(); });
  }
  disconnectedCallback() { this.#mo?.disconnect(); this.#ro?.disconnect(); this.#leave(); this.#offLang?.(); this.#offLang = null; }
  /** every word of its own, in the reader's language (again when the language changes) */
  #relabel() {
    const r = this.shadowRoot, p = r.querySelector(".pop");
    if (this.#role) this.setAttribute("aria-roledescription", t("kit.w.reader.role"));
    p.setAttribute("aria-label", t("kit.w.reader.passage"));
    r.querySelector(".rm").textContent = t("kit.w.reader.remove");
    this.#swatches();
    this.#status();
  }
  /** each colour's label: "Highlight yellow", or "Highlighted yellow" for the one the passage has */
  #swatches() {
    for (const b of this.shadowRoot.querySelectorAll(".sw")) {
      const on = b.getAttribute("aria-pressed") === "true";
      b.setAttribute("aria-label", t(on ? "kit.w.reader.highlighted" : "kit.w.reader.highlight", { color: t(`kit.w.reader.color.${b.dataset.c}`) }));
    }
  }
  attributeChangedCallback(n) {
    if (!this.isConnected) return;
    if (n === "heading" || n === "kicker") this.#rebuild();
    else { this.#applyVars(); if (n === "size") this.#relayoutSoon(); }
  }
  #applyVars() {
    this.style.setProperty("--fs", `${num(this.getAttribute("size"), 15, 27, 19)}px`);
    this.style.setProperty("--bl", String(num(this.getAttribute("light"), 0, 100, 80) / 100));
    this.style.setProperty("--warm", String(num(this.getAttribute("warm"), 0, 100, 45) / 100));
  }

  // -- what is read ---------------------------------------------------------------------------------------------
  get heading() { return this.getAttribute("heading") ?? ""; }
  set heading(v) { this.setAttribute("heading", v); }
  get kicker() { return this.getAttribute("kicker") ?? ""; }
  set kicker(v) { if (v) this.setAttribute("kicker", v); else this.removeAttribute("kicker"); }
  get size() { return num(this.getAttribute("size"), 15, 27, 19); }
  set size(v) { this.setAttribute("size", v); }
  get light() { return num(this.getAttribute("light"), 0, 100, 80); }
  set light(v) { this.setAttribute("light", v); }
  get warm() { return num(this.getAttribute("warm"), 0, 100, 45); }
  set warm(v) { this.setAttribute("warm", v); }
  get night() { return this.hasAttribute("night"); }
  set night(v) { this.toggleAttribute("night", !!v); }
  /** the paragraphs read: the ones set here, else the text of the <p> children */
  get paragraphs() { return this.#paras ?? [...this.querySelectorAll(":scope > p")].map((p) => p.textContent.trim()).filter(Boolean); }
  set paragraphs(v) { this.#paras = Array.isArray(v) ? v.map(String) : null; if (this.isConnected) this.#rebuild(); }
  get words() { return this.#words.length; }
  get pages() { return this.#pages.length; }
  get page() { return this.#pages.length ? this.#page + 1 : 0; }
  set page(n) { this.#show(Number(n) - 1, false); }
  /** the first word on the page now; set a word to turn to its page */
  get word() { return this.#pages[this.#page]?.first ?? 0; }
  set word(w) { this.go(w); }
  get selection() { return this.#sel ? { ...this.#sel, text: this.text(this.#sel.s, this.#sel.e) } : null; }
  get highlights() { return [...this.#hls.values()].map((h) => ({ ...h })); }
  set highlights(list) {
    this.#hls = new Map();
    for (const h of Array.isArray(list) ? list : []) if (h && typeof h.s === "number" && typeof h.e === "number") this.#hls.set(String(h.id ?? this.#id()), { id: String(h.id ?? this.#id()), s: h.s, e: h.e, color: COLORS.includes(h.color) ? h.color : "yellow" });
    this.#applyHighlights();
  }
  text(s, e) { return this.#words.slice(s, e + 1).join(" "); }
  next() { if (this.#page < this.#pages.length - 1) this.#turn(1); else this.#toast(t("kit.w.reader.end")); }
  prev() { if (this.#page > 0) this.#turn(-1); }
  go(w) { const n = this.#pages.findIndex((p) => w >= p.first && w <= p.last); if (n >= 0) this.#show(n, false); }
  clearSelection() { if (!this.#sel) return; this.#sel = null; this.#renderSel(); }
  /** highlights the selection (or the range given) in a colour; returns the highlight's id */
  highlight(color, range) {
    const r = range ?? this.#sel; if (!r || !COLORS.includes(color)) return null;
    const was = this.#hlAt(r.s);
    const h = was && this.#hls.get(was).s === r.s && this.#hls.get(was).e === r.e ? this.#hls.get(was) : null;
    const id = h ? h.id : this.#id();
    this.#hls.set(id, { id, s: r.s, e: r.e, color });
    this.#applyHighlights();
    this.#emit("highlight", { action: h ? "recolor" : "create", id, s: r.s, e: r.e, color, text: this.text(r.s, r.e) });
    if (range === undefined) { this.#sel = null; this.#renderSel(); }
    return id;
  }
  remove(id) {
    const h = this.#hls.get(id); if (!h) return;
    this.#hls.delete(id); this.#applyHighlights();
    this.#emit("highlight", { action: "remove", ...h, text: this.text(h.s, h.e) });
    this.#sel = null; this.#renderSel();
  }

  // -- the DOM: every word a span with an index, on both surfaces ----------------------------------------------
  #rebuild() {
    const keep = this.#built ? this.word : 0;
    const frag = document.createDocumentFragment(); let i = 0;
    const span = (w) => { const s = document.createElement("span"); s.className = "w"; s.dataset.i = i++; s.textContent = w; return s; };
    const put = (el, t) => { const ws = t.split(/\s+/).filter(Boolean); ws.forEach((w, k) => el.append(span(w + (k < ws.length - 1 ? " " : "")))); };
    if (this.heading) { const h = document.createElement("h2"); if (this.kicker) { const k = document.createElement("small"); k.textContent = this.kicker; h.append(k); } put(h, this.heading); frag.append(h); }
    const paras = this.paragraphs; this.#src = paras.join("\n");
    paras.forEach((p, pi) => { const el = document.createElement("p"); if (pi > 0) el.className = "b"; put(el, p); frag.append(el); });
    this.#words = [...frag.querySelectorAll(".w")].map((s) => s.textContent.trim());
    this.#a.querySelector(".content").replaceChildren(frag);
    this.#b.querySelector(".content").innerHTML = this.#a.querySelector(".content").innerHTML;
    this.#built = true; this.#sel = null; this.#renderSel();
    this.#layout(keep); this.#show(this.#page, false); this.#applyHighlights();
  }
  #relayoutSoon() { clearTimeout(this.#rt); this.#rt = setTimeout(() => { if (!this.#built || !this.clientHeight) return; this.#layout(this.word); this.#show(this.#page, false); this.#applyHighlights(); }, 120); }

  // -- pagination: measure the line boxes, cut at line boundaries ----------------------------------------------
  #layout(keepWord) {
    const content = this.#a.querySelector(".content");
    this.#a.classList.remove("hidden"); content.style.setProperty("--off", "0px");
    const cs = getComputedStyle(this);
    const pageH = Math.max(40, this.clientHeight - parseFloat(cs.getPropertyValue("--pad-top")) - parseFloat(cs.getPropertyValue("--pad-bottom")));
    this.#a.style.setProperty("--h", `${pageH}px`);
    const base = content.getBoundingClientRect().top;
    const lines = []; let cur = null;
    for (const s of content.querySelectorAll(".w")) {
      const r = s.getBoundingClientRect(), top = r.top - base, bot = r.bottom - base;
      if (!cur || top > cur.bot - 2) { cur = { top, bot, first: +s.dataset.i, last: +s.dataset.i }; lines.push(cur); }
      else { cur.bot = Math.max(cur.bot, bot); cur.last = +s.dataset.i; }
    }
    const pages = []; let li = 0;
    while (li < lines.length) {
      const pg = { top: li === 0 ? 0 : lines[li].top, first: lines[li].first, bottom: lines[li].bot, last: lines[li].last }; let took = 0;
      while (li < lines.length && lines[li].bot - pg.top <= pageH) { pg.bottom = lines[li].bot; pg.last = lines[li].last; li++; took++; }
      if (!took) li++;   // a line taller than a page is a page of its own
      pages.push(pg);
    }
    this.#pages = pages;
    if (keepWord != null) this.#page = Math.max(0, pages.findIndex((p) => keepWord >= p.first && keepWord <= p.last));
    this.#page = Math.min(this.#page, Math.max(0, pages.length - 1));
    this.#emit("layout", { pages: pages.length, words: this.#words.length });
  }
  #paint(surface, n) {
    const pg = this.#pages[n]; if (!pg) return;
    surface.style.setProperty("--h", `${pg.bottom - pg.top}px`);
    surface.querySelector(".content").style.setProperty("--off", `${pg.top}px`);
    surface.dataset.page = n;
  }
  #show(n, animate = true, dir = 1) {
    if (!this.#pages.length) { this.#status(); return; }
    n = Math.max(0, Math.min(this.#pages.length - 1, n));
    if (this.#page !== n || !animate) this.#leave();
    this.#page = n; this.#paint(this.#a, n); this.#a.style.transform = ""; this.#b.classList.add("hidden");
    this.#enteredAt = Date.now();
    const pg = this.#pages[n];
    this.#emit("page", { page: n + 1, pages: this.#pages.length, first: pg.first, last: pg.last, dir });
    this.#status(); this.clearSelection();
  }
  #leave() {
    if (!this.#enteredAt) return;
    const pg = this.#pages[this.#page];
    this.#emit("leave", { page: this.#page + 1, dwellMs: Date.now() - this.#enteredAt, words: pg ? pg.last - pg.first + 1 : 0 });
    this.#enteredAt = 0;
  }
  #status() {
    const r = this.shadowRoot, n = this.#pages.length;
    r.querySelector(".where").textContent = n ? `${this.heading ? `${this.heading} · ` : ""}${t("kit.w.reader.of", { i: this.#page + 1, n })}` : "";
    r.querySelector(".bar i").style.width = n ? `${((this.#page + 1) / n) * 100}%` : "0";
  }
  #turn(dir, fromDrag) {
    const n = this.#page + dir; if (n < 0 || n >= this.#pages.length) return;
    const W = this.clientWidth, A = this.#a, B = this.#b;
    this.#paint(B, n); B.classList.remove("hidden");
    if (!fromDrag) { B.style.transition = "none"; B.style.transform = `translateX(${dir * W}px)`; A.style.transform = ""; void B.offsetWidth; }
    A.classList.add("turning"); B.classList.add("turning"); B.style.transition = "";
    A.style.transform = `translateX(${-dir * W}px)`; B.style.transform = "translateX(0)";
    let done = false;
    const finish = () => {
      if (done) return; done = true;
      A.classList.remove("turning"); B.classList.remove("turning");
      this.#a = B; this.#b = A; A.style.transform = "";
      this.#show(n, true, dir);
    };
    B.addEventListener("transitionend", finish, { once: true });
    setTimeout(finish, 400);   // a surface with no transition (reduced motion, a hidden tab) still arrives
  }

  // -- gestures ------------------------------------------------------------------------------------------------
  #bind() {
    const st = this.shadowRoot.querySelector(".stage"); let p0 = null, moved = false, lp = 0, dragging = false;
    const W = () => this.clientWidth;
    st.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      p0 = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId }; moved = false; dragging = false;
      clearTimeout(lp); lp = setTimeout(() => { if (!moved && p0) { this.#startSelect(p0.x, p0.y); p0 = null; } }, 420);
    });
    st.addEventListener("pointermove", (e) => {
      if (!p0) return; const dx = e.clientX - p0.x, dy = e.clientY - p0.y;
      if (!moved && Math.hypot(dx, dy) > 8) { moved = true; clearTimeout(lp); }
      if (!moved) return;
      if (!dragging && Math.abs(dx) > Math.abs(dy)) { dragging = true; st.setPointerCapture(e.pointerId); }
      if (!dragging) return;
      const dir = dx < 0 ? 1 : -1, n = this.#page + dir;
      if (n < 0 || n >= this.#pages.length) { this.#a.style.transform = `translateX(${dx * 0.25}px)`; return; }
      if (this.#b.dataset.page != n || this.#b.classList.contains("hidden")) { this.#paint(this.#b, n); this.#b.classList.remove("hidden"); }
      this.#a.style.transform = `translateX(${dx}px)`; this.#b.style.transform = `translateX(${dx + dir * W()}px)`;
    });
    const up = (e) => {
      clearTimeout(lp); if (!p0) return; const dx = e.clientX - p0.x, dt = Math.max(1, Date.now() - p0.t); const was = p0; p0 = null;
      if (dragging) {
        const dir = dx < 0 ? 1 : -1, n = this.#page + dir, far = Math.abs(dx) > W() * 0.22 || Math.abs(dx) / dt > 0.5;
        if (n >= 0 && n < this.#pages.length && far) { this.#turn(dir, true); return; }
        const A = this.#a, B = this.#b;
        A.classList.add("turning"); B.classList.add("turning"); A.style.transform = ""; B.style.transform = `translateX(${dir * W()}px)`;
        setTimeout(() => { A.classList.remove("turning"); B.classList.remove("turning"); B.classList.add("hidden"); }, 330);
        return;
      }
      if (moved) return;
      if (this.#sel) { this.clearSelection(); return; }
      const hit = e.composedPath().find((el) => el instanceof Element && el.classList?.contains("w") && el.dataset.hl);
      if (hit) { this.#openAt(+hit.dataset.i); return; }
      const x = (was.x - this.getBoundingClientRect().left) / W();
      if (x < 0.3) this.prev(); else if (x > 0.7) this.next(); else this.#emit("tap", { page: this.#page + 1 });
    };
    st.addEventListener("pointerup", up); st.addEventListener("pointercancel", (e) => { clearTimeout(lp); if (dragging) up(e); else p0 = null; });
    st.addEventListener("contextmenu", (e) => e.preventDefault());
    this.addEventListener("keydown", (e) => {
      if (e.target !== this) return;
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") { e.preventDefault(); this.next(); }
      else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); this.prev(); }
      else if (e.key === "Home") { e.preventDefault(); this.#show(0); }
      else if (e.key === "End") { e.preventDefault(); this.#show(this.#pages.length - 1); }
      else if (e.key === "Escape") this.clearSelection();
    });
    document.addEventListener("visibilitychange", () => { if (document.hidden) this.#leave(); else if (this.isConnected && this.#pages.length) this.#enteredAt = Date.now(); });
  }

  // -- selection: a long press picks the sentence, handles adjust by word ------------------------------------
  #wordAt(x, y) { const el = this.shadowRoot.elementFromPoint(x, y); return el && el.classList?.contains("w") ? +el.dataset.i : null; }
  #spanOf(i) { return this.#a.querySelector(`.w[data-i="${i}"]`); }
  #sentence(i) {
    const end = (w) => /[.!?…]["”’']?$/.test(w); let s = i, e = i;
    while (s > 0 && !end(this.#words[s - 1])) s--;
    while (e < this.#words.length - 1 && !end(this.#words[e])) e++;
    const par = (k) => this.#spanOf(k)?.parentElement, p = par(i);
    while (s < i && par(s) !== p) s++; while (e > i && par(e) !== p) e--;
    return [s, e];
  }
  #startSelect(x, y) {
    const i = this.#wordAt(x, y); if (i == null) return;
    const [s, e] = this.#sentence(i); this.#sel = { s, e }; this.#renderSel();
    this.#emit("select", { s, e, text: this.text(s, e) });
    navigator.vibrate?.(8);
  }
  #renderSel() {
    const r = this.shadowRoot;
    this.#a.querySelectorAll(".w.sel").forEach((w) => w.classList.remove("sel"));
    r.querySelectorAll(".handle").forEach((h) => h.remove());
    if (!this.#sel) { this.#pop(false); return; }
    const { s, e } = this.#sel;
    for (let i = s; i <= e; i++) this.#spanOf(i)?.classList.add("sel");
    const first = this.#spanOf(s), last = this.#spanOf(e), host = this.getBoundingClientRect();
    if (first) this.#handle(first.getBoundingClientRect(), host, "s");
    if (last) this.#handle(last.getBoundingClientRect(), host, "e");
    this.#pop(true);
  }
  #handle(rect, host, which) {
    const h = document.createElement("div"); h.className = "handle";
    h.style.left = `${(which === "s" ? rect.left : rect.right) - host.left}px`; h.style.top = `${(which === "s" ? rect.top : rect.bottom) - host.top}px`;
    this.shadowRoot.append(h);
    h.addEventListener("pointerdown", (e) => { h.setPointerCapture(e.pointerId); e.stopPropagation(); });
    h.addEventListener("pointermove", (e) => {
      if (!h.hasPointerCapture(e.pointerId) || !this.#sel) return;
      h.style.display = "none"; const i = this.#wordAt(e.clientX, e.clientY); h.style.display = "";
      if (i == null) return;
      if (which === "s" && i <= this.#sel.e) this.#sel.s = i; if (which === "e" && i >= this.#sel.s) this.#sel.e = i;
      this.#a.querySelectorAll(".w.sel").forEach((w) => w.classList.remove("sel"));
      for (let k = this.#sel.s; k <= this.#sel.e; k++) this.#spanOf(k)?.classList.add("sel");
      const hb = this.getBoundingClientRect(); h.style.left = `${e.clientX - hb.left}px`; h.style.top = `${e.clientY - hb.top}px`;
    });
    h.addEventListener("pointerup", () => { if (!this.#sel) return; this.#renderSel(); this.#emit("select", { ...this.#sel, text: this.text(this.#sel.s, this.#sel.e) }); });
  }
  /** the passage's box in the host's coordinates: its first line's top to its last line's bottom */
  #spanRect(s, e) {
    const host = this.getBoundingClientRect(); let top = Infinity, bottom = -Infinity, left = Infinity;
    for (let k = s; k <= e; k++) { const r = this.#spanOf(k)?.getBoundingClientRect(); if (!r || !r.width) continue; top = Math.min(top, r.top); bottom = Math.max(bottom, r.bottom); left = Math.min(left, r.left); }
    return top === Infinity ? null : { top: top - host.top, bottom: bottom - host.top, left: left - host.left };
  }
  #pop(on) {
    const p = this.shadowRoot.querySelector(".pop");
    if (!on || !this.#sel) { p.hidden = true; return; }
    const id = this.#hlAt(this.#sel.s), h = id ? this.#hls.get(id) : null, same = h && h.s === this.#sel.s && h.e === this.#sel.e;
    p.querySelectorAll(".sw").forEach((b) => b.setAttribute("aria-pressed", String(!!(same && h.color === b.dataset.c))));
    this.#swatches();
    p.querySelector(".rm").hidden = !same;
    p.hidden = false;
    const box = this.#spanRect(this.#sel.s, this.#sel.e), ph = p.offsetHeight, H = this.clientHeight;
    let top = box ? box.bottom + 10 : 12;
    if (top + ph > H - 8) top = Math.max(8, (box ? box.top : H) - ph - 10);
    p.style.top = `${top}px`;
  }
  #openAt(i) {
    const id = this.#hlAt(i); if (!id) return;
    const h = this.#hls.get(id); this.#sel = { s: h.s, e: h.e }; this.#renderSel();
    this.#emit("highlight", { action: "open", ...h, text: this.text(h.s, h.e) });
  }

  // -- highlights, anchored to word indexes ---------------------------------------------------------------------
  #id() { return `h${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`; }
  #hlAt(i) { return this.#spanOf(i)?.dataset.hl ?? null; }
  #applyHighlights() {
    for (const sf of [this.#a, this.#b]) {
      sf.querySelectorAll(".w[data-hl]").forEach((w) => { delete w.dataset.hl; w.style.removeProperty("--hc"); });
      for (const h of this.#hls.values()) for (let i = h.s; i <= h.e; i++) { const w = sf.querySelector(`.w[data-i="${i}"]`); if (w) { w.dataset.hl = h.id; w.style.setProperty("--hc", `var(--hl-${h.color})`); } }
    }
  }
  #toast(msg) { const t = this.shadowRoot.querySelector(".toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(this.#tt); this.#tt = setTimeout(() => t.classList.remove("on"), 1400); }
  #emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { bubbles: true, composed: true, detail })); }
}

if (!customElements.get("tc-reader")) customElements.define("tc-reader", TcReader);
export { TcReader };
