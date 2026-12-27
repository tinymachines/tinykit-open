// <tc-params>: a few parameters as one sentence. Its children are tiles (<tc-param name="res" …>); `template` is the
// sentence, with {name} where each value goes:
//   <tc-params template="{res} dpi {mode} scan of {area} from the {src}, saved as {fmt}">
//     <tc-param name="res" label="Resolution" value="400" options="200=200 dpi|400=400 dpi"></tc-param> …
//   </tc-params>
// Each value reads bold and underlined in the sentence. A press on one opens that parameter alone, just under the
// sentence: its label and "3 of 5" on the first line, the choices in a row on the second (scrolling sideways, the
// chosen one ink-filled); a pick closes it. Tiles not named in the sentence (the rarer ones) sit behind a More
// button, as the tiles they are. So a phone sees every choice without scrolling. Plain JavaScript, no framework.
// Arrow keys on a value step it without opening; Enter, Space or Arrow Down open the row; in it the arrow keys move,
// Enter or Space pick, Escape closes. A pick sets the tile's value and the tile fires `change` (bubbling), so a
// listener on the tile or on <tc-params> hears it, with the tile as the target. `.values` is every tile's value by
// name; `.open` is the name of the parameter opened, or null. The `more` attribute keeps the rarer tiles shown.
import "./tc-param.js";
import { t, onLang } from "../lib/copy.ts";

const css = `
:host { display: block; position: relative; flex: 1 1 100%; min-width: 0; font-family: var(--sans, system-ui); color: var(--ink, #111); } /* in a .controls row it takes the whole row */
:host([open]) { z-index: 6; }
.head { position: relative; }
.line { margin: 0; font: 500 19px/1.7 var(--sans, system-ui); overflow-wrap: anywhere; }
.line[hidden] { display: none; }
.slot { display: inline; margin: 0; padding: 0 2px; background: none; border: 0; border-radius: 3px; color: var(--ink, #111); font: inherit; font-weight: 700;
        text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 4px; cursor: pointer; }
.slot:focus-visible { outline: 3px solid var(--c3, #e0a800); outline-offset: 2px; }
.slot[aria-expanded=true] { background: var(--ink, #111); color: var(--sheet, #fff); text-decoration: none; padding: 0 7px; }
.slot.none { color: var(--mute, #667); font-weight: 600; }
.slot:disabled { cursor: default; color: var(--mute, #667); text-decoration-style: dotted; }
.tray { position: absolute; top: calc(100% + 4px); left: 0; right: 0; z-index: 1; box-sizing: border-box; min-height: 64px; padding: 0 12px 6px;
        background: var(--sheet, #fff); border: 1.5px solid var(--ink, #111); border-radius: 4px; box-shadow: 0 4px 14px rgb(0 0 0 / .18);
        transform-origin: top center; transition: transform .14s ease-out, opacity .1s; }
.tray[hidden] { display: none; }
.tray.in { transform: scaleY(.4); opacity: 0; }
.lab { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; min-height: 22px; padding-top: 4px; font: 600 13px/18px var(--sans, system-ui); color: var(--mute, #667); }
.lab .count { flex: 0 0 auto; font-variant-numeric: tabular-nums; }
.lab .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.row { display: flex; height: 44px; margin: 0 -12px; padding: 0 10px; overflow-x: auto; overflow-y: hidden; scrollbar-width: thin; }
.row button { flex: 0 0 auto; min-height: 100%; margin: 0; padding: 0 14px; background: none; border: 0; border-right: 1.5px solid var(--line, #ccd); color: var(--ink, #111);
              font: 600 16px var(--sans, system-ui); white-space: nowrap; cursor: pointer; }
.row button:last-child { border-right: 0; }
.row button[aria-selected=true] { background: var(--ink, #111); color: var(--sheet, #fff); }
.row button:focus-visible { outline: 3px solid var(--c3, #e0a800); outline-offset: -4px; }
.fold { margin-top: 10px; }
.fold[hidden] { display: none; }
.more { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; box-sizing: border-box; max-width: 100%; margin: 0; padding: 5px 12px 5px 10px; background: none; border: 1.5px solid var(--line, #ccd); border-radius: 4px;
        color: var(--ink, #111); font: 600 14px/20px var(--sans, system-ui); cursor: pointer; }
.more[hidden] { display: none; }
.more:focus-visible { outline: 3px solid var(--c3, #e0a800); outline-offset: 2px; }
.more .arrow { flex: 0 0 auto; width: 9px; height: 9px; margin: -4px 2px 0; border: solid var(--ink, #111); border-width: 0 2px 2px 0; transform: rotate(45deg); transition: transform .15s; }
.more[aria-expanded=true] .arrow { transform: rotate(-135deg); margin: 4px 2px 0; }
.more .sum { font-weight: 500; color: var(--mute, #667); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.more[aria-expanded=true] .sum { display: none; }
.rest { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(15em, 100%), 1fr)); gap: 10px; margin-top: 10px; }
.rest[hidden] { display: none; }
::slotted(tc-param) { --tc-param-w: 100%; }
@media (prefers-reduced-motion: reduce) { .tray, .more .arrow { transition: none; } }
`;

const nameOf = (p) => p.getAttribute("name") ?? p.label;

class TcParams extends HTMLElement {
  static observedAttributes = ["template", "more"];
  #on = null; #outside = null; #watch = null; #queued = false; #building = false; #offLang = null;
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open", slotAssignment: "manual" });
    root.innerHTML = `<style>${css}</style>
      <div class="head">
        <p class="line" part="line"></p>
        <div class="tray" part="tray" hidden>
          <span class="lab"><span class="name"></span><span class="count"></span></span>
          <div class="row" role="listbox"></div>
        </div>
      </div>
      <div class="fold" hidden>
        <button type="button" class="more" aria-expanded="false"><span class="arrow" aria-hidden="true"></span><span class="word"></span><span class="sum"></span></button>
        <div class="rest" part="rest" hidden><slot name="rest"></slot></div>
      </div>`;
    this.line = root.querySelector(".line");
    this.tray = root.querySelector(".tray");
    this.row = root.querySelector(".row");
    this.fold = root.querySelector(".fold");
    this.rest = root.querySelector(".rest");
    this.more = root.querySelector(".more");
    this.restSlot = root.querySelector("slot");
    this.line.addEventListener("click", (e) => {
      const b = e.target.closest(".slot");
      if (!b || b.disabled) return;
      if (this.#on === b.dataset.n) this.close(); else this.show(b.dataset.n);
    });
    this.line.addEventListener("keydown", (e) => {
      const b = e.target.closest(".slot"), p = b && !b.disabled ? this.param(b.dataset.n) : null;
      if (!p) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); this.#step(p, e.key === "ArrowRight" ? 1 : -1); }
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); this.show(b.dataset.n); }
      else if (e.key === "Escape" && this.#on) { e.preventDefault(); this.close(); }
    });
    this.row.addEventListener("click", (e) => { const b = e.target.closest("button[role=option]"); const p = b && this.param(this.#on); if (p) { this.#set(p, b.dataset.v); this.close(); } });
    this.row.addEventListener("keydown", (e) => {
      const bs = [...this.row.querySelectorAll("button[role=option]")];
      const i = bs.indexOf(root.activeElement);
      const go = (j) => { bs[Math.max(0, Math.min(bs.length - 1, j))]?.focus(); };
      if (e.key === "ArrowRight" || e.key === "ArrowDown") go(i + 1);
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") go(i - 1);
      else if (e.key === "Home") go(0);
      else if (e.key === "End") go(bs.length - 1);
      else if (e.key === "Escape" || e.key === "Tab") { this.close(); if (e.key === "Tab") return; }
      else return;
      e.preventDefault();
    });
    this.more.addEventListener("click", () => this.toggleAttribute("more"));
    // a tile redrawn (a property set by the page, a pick in the rest grid): the sentence follows it
    this.addEventListener("render", () => this.#queue());
    this.addEventListener("change", () => this.#queue());
    this.addEventListener("focusout", (e) => { if (this.#on && !this.#building && !this.contains(e.relatedTarget) && !root.contains(e.relatedTarget)) this.close(false); });
  }
  connectedCallback() {
    customElements.upgrade(this); // children written as HTML are tiles before the first render
    this.#watch = new MutationObserver(() => this.#queue());
    this.#watch.observe(this, { childList: true, attributes: true, subtree: true, attributeFilter: ["name"] });
    this.#offLang = onLang(() => this.#render());
    this.#render();
  }
  disconnectedCallback() { this.#unwatch(); this.#watch?.disconnect(); this.#watch = null; this.#offLang?.(); this.#offLang = null; }
  attributeChangedCallback() { this.#render(); }
  get template() { return this.getAttribute("template") ?? ""; }
  set template(v) { this.setAttribute("template", v); }
  /** The tiles, in order. */
  get params() { return [...this.children].filter((e) => e.localName === "tc-param"); }
  /** The tile named so, or null. */
  param(n) { return this.params.find((p) => nameOf(p) === n) ?? null; }
  /** Every tile's value, by name. */
  get values() { return Object.fromEntries(this.params.map((p) => [nameOf(p), p.value])); }
  /** The name of the parameter opened under the sentence, or null. */
  get open() { return this.#on; }

  /** Open one parameter's choices under the sentence. */
  show(n) {
    const p = this.param(n);
    if (!p || p.disabled) return;
    const was = this.#on;
    this.#on = n;
    this.setAttribute("open", "");
    this.#render();
    this.tray.hidden = false;
    if (!was) { this.tray.classList.add("in"); requestAnimationFrame(() => this.tray.classList.remove("in")); }
    const on = this.row.querySelector("button[aria-selected=true]") ?? this.row.querySelector("button");
    if (on) { on.focus({ preventScroll: true }); this.row.scrollLeft = Math.max(0, on.offsetLeft - (this.row.clientWidth - on.offsetWidth) / 2); }
    if (!this.#outside) {
      this.#outside = (e) => { if (!e.composedPath().includes(this)) this.close(false); };
      document.addEventListener("pointerdown", this.#outside, true);
    }
  }
  /** Close the choices; focus goes back to the value in the sentence unless told not to. */
  close(refocus = true) {
    if (!this.#on) return;
    const n = this.#on;
    this.#on = null;
    this.removeAttribute("open");
    this.tray.hidden = true;
    this.#unwatch();
    this.#render();
    if (refocus) this.#slot(n)?.focus({ preventScroll: true });
  }
  #unwatch() { if (this.#outside) { document.removeEventListener("pointerdown", this.#outside, true); this.#outside = null; } }
  #slot(n) { return this.line.querySelector(`.slot[data-n="${CSS.escape(n)}"]`); }
  #queue() { if (this.#queued) return; this.#queued = true; queueMicrotask(() => { this.#queued = false; this.#render(); }); }
  #step(p, by) {
    const o = p.options ?? [];
    if (!o.length) return;
    const i = o.findIndex((x) => x.value === p.value);
    const j = Math.max(0, Math.min(o.length - 1, i + by));
    if (j !== i) this.#set(p, o[j].value);
  }
  #set(p, v) {
    if (v === p.value) return;
    p.value = v;
    p.dispatchEvent(new Event("change", { bubbles: true }));
  }
  #render() {
    if (!this.line) return;
    const kids = this.params, tpl = this.template, used = new Set();
    // the sentence: words as written, a button where each {name} is. The line is rebuilt only when its shape changes
    // (a value in it keeps focus while an arrow key steps it); otherwise each button is brought up to date in place.
    const parts = [];
    const re = /\{([^{}]+)\}/g;
    let last = 0, m;
    while ((m = re.exec(tpl))) {
      if (m.index > last) parts.push({ text: tpl.slice(last, m.index) });
      const n = m[1].trim(), p = kids.find((k) => nameOf(k) === n);
      if (p) { used.add(n); parts.push({ n, p }); } else parts.push({ text: m[0] }); // a name with no tile stays as written, so the slip shows
      last = re.lastIndex;
    }
    if (last < tpl.length) parts.push({ text: tpl.slice(last) });
    const shape = parts.map((x) => x.n ?? `\u0003${x.text}`).join("\u0001");
    if (this.line.dataset.shape !== shape) {
      this.line.dataset.shape = shape;
      const had = this.shadowRoot.activeElement?.dataset?.n;
      this.#building = true;
      this.line.replaceChildren(...parts.map((x) => { if (!x.n) return x.text; const b = document.createElement("button"); b.type = "button"; b.className = "slot"; b.dataset.n = x.n; b.setAttribute("aria-haspopup", "listbox"); return b; }));
      if (had) this.#slot(had)?.focus({ preventScroll: true });
      this.#building = false;
    }
    for (const { n, p } of parts) {
      if (!n) continue;
      const c = p.chosen ?? null, b = this.#slot(n);
      b.textContent = c ? c.label : t("kit.w.params.choose");
      b.classList.toggle("none", !c);
      b.disabled = p.disabled;
      b.setAttribute("aria-expanded", this.#on === n ? "true" : "false");
      b.setAttribute("aria-label", t("kit.w.params.said", { label: p.label, value: c ? c.label : t("kit.w.params.none"), n: (p.options ?? []).length }));
    }
    this.line.hidden = !tpl;
    // the rest: the tiles the sentence leaves out, behind More (shown outright when there is no sentence)
    const rest = kids.filter((k) => !used.has(nameOf(k)));
    this.restSlot.assign(...rest);
    this.fold.hidden = !rest.length;
    const shown = !tpl || this.hasAttribute("more");
    this.rest.hidden = !shown;
    this.more.hidden = !tpl;
    this.more.setAttribute("aria-expanded", shown ? "true" : "false");
    this.more.querySelector(".word").textContent = t("kit.w.params.more");
    this.more.querySelector(".sum").textContent = rest.map((p) => `${p.label} ${p.chosen?.label ?? t("kit.w.params.none")}`).join(", ");
    // the parameter opened, if any: its label and count, its choices
    const p = this.#on ? kids.find((k) => nameOf(k) === this.#on) : null;
    if (this.#on && (!p || p.disabled)) { this.close(false); return; }
    if (!p) return;
    const o = p.options ?? [], i = o.findIndex((x) => x.value === p.value);
    this.tray.querySelector(".name").textContent = p.label;
    this.tray.querySelector(".count").textContent = o.length ? t("kit.w.param.of", { i: i < 0 ? "–" : i + 1, n: o.length }) : "";
    this.row.setAttribute("aria-label", p.label);
    const want = `${this.#on}\u0002${o.map((x) => `${x.value}\u0000${x.label}`).join("\u0001")}`;
    if (this.row.dataset.want !== want) {
      this.row.dataset.want = want;
      this.row.replaceChildren(...o.map((x) => { const el = document.createElement("button"); el.type = "button"; el.setAttribute("role", "option"); el.tabIndex = -1; el.dataset.v = x.value; el.textContent = x.label; return el; }));
    }
    for (const el of this.row.children) el.setAttribute("aria-selected", el.dataset.v === p.value ? "true" : "false");
  }
}
if (!customElements.get("tc-params")) customElements.define("tc-params", TcParams);
