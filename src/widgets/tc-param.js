// <tc-param>: one parameter, picked from a few choices, dropped sideways. A tile of a standard size (the label and
// "2 of 6" on one line, the value under it) that stacks in clean rows and columns; a press opens the choices in a row
// beside it, to the right where there is room, to the left otherwise, and over the tile's own value line on a phone,
// where the row scrolls sideways within the tile's own width. A pick closes it. Not the browser's <select>: the same look on every phone, the
// chosen one ink-filled, nothing ever drops down over the next row. Plain JavaScript, no framework.
//   <tc-param label="Resolution" value="400" options="200=200 dpi|300=300 dpi|400=400 dpi"></tc-param>
// `options` is "a|b|c", "value=Label|…", a JSON array of strings or {value, label}, or set as a property (an array).
// Arrow keys on the tile change the value without opening; Enter, Space or Arrow Down open the row; in it, the arrow
// keys move, Enter or Space pick, Escape closes. Fires `change` (bubbling) on a pick; read `.value`; fires `render`
// (bubbling) after each redraw, for a parent that follows it. A `.params` grid in the kit's CSS lays tiles out in
// columns that fill the width; <tc-params> (tc-params.js) writes a few of them, each with a `name`, as one sentence.
import { t, onLang } from "../lib/copy.ts";

const css = `
:host { display: block; position: relative; width: var(--tc-param-w, 15em); max-width: 100%; font-family: var(--sans, system-ui); color: var(--ink, #111); }
:host([open]) { z-index: 6; }
:host([disabled]) .tile { opacity: .5; cursor: default; }
.tile { display: grid; width: 100%; box-sizing: border-box; min-height: 64px; margin: 0; padding: 0 12px; text-align: left; cursor: pointer;
        background: var(--sheet, #fff); color: var(--ink, #111); border: 1.5px solid var(--ink, #111); border-radius: 4px; font: inherit; }
.tile:focus-visible { outline: 3px solid var(--c3, #e0a800); outline-offset: 2px; }
:host([open]) .tile { border-color: var(--ink, #111); background: var(--tint, #f2f2f2); }
.lab { display: flex; justify-content: space-between; gap: 8px; align-items: baseline; min-height: 22px; padding-top: 4px; font: 600 13px/18px var(--sans, system-ui); color: var(--mute, #667); }
.lab .count { flex: 0 0 auto; font-variant-numeric: tabular-nums; }
.lab .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.val { display: flex; justify-content: space-between; align-items: center; gap: 8px; min-height: 36px; font: 600 17px/1.2 var(--sans, system-ui); }
.val b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.val b.none { color: var(--mute, #667); font-weight: 500; }
.val .arrow { flex: 0 0 auto; width: 10px; height: 10px; border: solid var(--ink, #111); border-width: 2px 2px 0 0; transform: rotate(45deg); margin-right: 3px; transition: transform .15s; }
:host([open]) .val .arrow { transform: rotate(-135deg); margin-right: 0; margin-left: 3px; }
:host([side=left]) .val .arrow { transform: rotate(-135deg); }
:host([side=left][open]) .val .arrow { transform: rotate(45deg); }
.tray { position: absolute; top: 25px; z-index: 1; display: flex; box-sizing: border-box; height: 40px; max-width: var(--max, none); overflow-x: auto; overflow-y: hidden; scrollbar-width: thin;
        background: var(--sheet, #fff); border: 1.5px solid var(--ink, #111); border-radius: 4px; box-shadow: 0 4px 14px rgb(0 0 0 / .18);
        transform-origin: left center; transition: transform .14s ease-out, opacity .1s; }
.tray[hidden] { display: none; }
:host([side=right]) .tray { left: calc(100% - 1.5px); border-top-left-radius: 0; border-bottom-left-radius: 0; }
:host([side=left]) .tray { right: calc(100% - 1.5px); transform-origin: right center; border-top-right-radius: 0; border-bottom-right-radius: 0; }
:host([side=over]) .tray { left: -1.5px; }
.tray.in { transform: scaleX(.2); opacity: 0; }
.tray button { flex: 0 0 auto; min-height: 100%; margin: 0; padding: 0 14px; background: none; border: 0; border-right: 1.5px solid var(--line, #ccd); color: var(--ink, #111);
               font: 600 16px var(--sans, system-ui); white-space: nowrap; cursor: pointer; }
.tray button:last-child { border-right: 0; }
.tray button[aria-selected=true] { background: var(--ink, #111); color: var(--sheet, #fff); }
.tray button:focus-visible { outline: 3px solid var(--c3, #e0a800); outline-offset: -4px; }
@media (prefers-reduced-motion: reduce) { .tray, .val .arrow { transition: none; } }
`;

/** "a|b|c", "v=Label|…", or a JSON array of strings or {value, label}: as [{value, label}]. */
function parse(s) {
  if (!s) return [];
  if (s.trim().startsWith("[")) { try { return norm(JSON.parse(s)); } catch { return []; } }
  return s.split("|").map((p) => { const i = p.indexOf("="); return i < 0 ? { value: p.trim(), label: p.trim() } : { value: p.slice(0, i).trim(), label: p.slice(i + 1).trim() }; });
}
const norm = (a) => (Array.isArray(a) ? a.map((o) => (typeof o === "string" ? { value: o, label: o } : { value: String(o.value), label: String(o.label ?? o.value) })) : []);

class TcParam extends HTMLElement {
  static observedAttributes = ["label", "value", "options", "disabled"];
  #opts = []; #v = null; #given = false; #outside = null; #offLang = null;
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${css}</style>
      <button type="button" class="tile" part="tile" aria-haspopup="listbox" aria-expanded="false">
        <span class="lab"><span class="name"></span><span class="count"></span></span>
        <span class="val"><b></b><span class="arrow" aria-hidden="true"></span></span>
      </button>
      <div class="tray" part="tray" role="listbox" hidden></div>`;
    this.tile = root.querySelector(".tile");
    this.tray = root.querySelector(".tray");
    this.tile.addEventListener("click", () => (this.open ? this.close() : this.show()));
    this.tile.addEventListener("keydown", (e) => {
      if (this.disabled) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); this.#step(e.key === "ArrowRight" ? 1 : -1, true); }
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); this.show(); }
      else if (e.key === "Escape" && this.open) { e.preventDefault(); this.close(); }
    });
    this.tray.addEventListener("click", (e) => { const b = e.target.closest("button[role=option]"); if (b) this.#pick(b.dataset.v); });
    this.tray.addEventListener("keydown", (e) => {
      const bs = [...this.tray.querySelectorAll("button[role=option]")];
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
    this.addEventListener("focusout", (e) => { if (this.open && !this.contains(e.relatedTarget) && !root.contains(e.relatedTarget)) this.close(false); });
  }
  connectedCallback() { if (!this.#given && this.hasAttribute("value")) this.#v = this.getAttribute("value"); this.#offLang = onLang(() => this.#render()); this.#render(); }
  disconnectedCallback() { this.#unwatch(); this.#offLang?.(); this.#offLang = null; }
  attributeChangedCallback(name, _was, now) {
    if (name === "options") this.#opts = parse(now);
    else if (name === "value" && !this.#given) this.#v = now;
    this.#render();
  }
  // properties too: React 19 sets a custom element's props as properties when they exist
  get options() { return this.#opts; }
  set options(a) { this.#opts = typeof a === "string" ? parse(a) : norm(a); this.#render(); }
  get value() { return this.#v; }
  set value(v) { this.#given = true; this.#v = v == null ? null : String(v); this.#render(); }
  get label() { return this.getAttribute("label") ?? ""; }
  set label(v) { this.setAttribute("label", v); }
  get disabled() { return this.hasAttribute("disabled"); }
  set disabled(v) { if (v) this.setAttribute("disabled", ""); else this.removeAttribute("disabled"); }
  get open() { return this.hasAttribute("open"); }
  /** The chosen option, or null. */
  get chosen() { return this.#opts.find((o) => o.value === this.#v) ?? null; }

  /** Open the row of choices beside the tile (over it where neither side has room). */
  show() {
    if (this.disabled || this.open) return;
    this.#render();
    this.setAttribute("open", "");
    this.tile.setAttribute("aria-expanded", "true");
    this.tray.hidden = false;
    this.tray.style.removeProperty("--max");
    this.#place();
    this.tray.classList.add("in");
    requestAnimationFrame(() => this.tray.classList.remove("in"));
    const on = this.tray.querySelector("button[aria-selected=true]") ?? this.tray.querySelector("button");
    if (on) { on.focus({ preventScroll: true }); this.tray.scrollLeft = Math.max(0, on.offsetLeft - (this.tray.clientWidth - on.offsetWidth) / 2); }
    this.#outside = (e) => { if (!e.composedPath().includes(this)) this.close(false); };
    document.addEventListener("pointerdown", this.#outside, true);
  }
  /** Close the row; focus goes back to the tile unless told not to. */
  close(refocus = true) {
    if (!this.open) return;
    this.removeAttribute("open");
    this.tile.setAttribute("aria-expanded", "false");
    this.tray.hidden = true;
    this.#unwatch();
    if (refocus) this.tile.focus({ preventScroll: true });
  }
  #unwatch() { if (this.#outside) { document.removeEventListener("pointerdown", this.#outside, true); this.#outside = null; } }

  #place() {
    const r = this.getBoundingClientRect(), gap = 8, room = document.documentElement.clientWidth;
    const w = this.tray.scrollWidth + 3;
    const side = r.right + w <= room - gap ? "right" : r.left - w >= gap ? "left" : "over";
    this.setAttribute("side", side);
    if (side === "over") this.tray.style.setProperty("--max", `${Math.max(120, Math.min(Math.round(r.width) + 3, Math.floor(room - gap - r.left)))}px`);
  }
  #step(by, say) {
    if (!this.#opts.length) return;
    const i = this.#opts.findIndex((o) => o.value === this.#v);
    const j = Math.max(0, Math.min(this.#opts.length - 1, i + by));
    if (j === i) return;
    this.#set(this.#opts[j].value, say);
  }
  #pick(v) { this.#set(v, true); this.close(); }
  #set(v, say) {
    if (v === this.#v) return;
    this.#given = true;
    this.#v = v;
    this.#render();
    if (say) this.dispatchEvent(new Event("change", { bubbles: true }));
  }
  #render() {
    if (!this.tile) return;
    const sr = this.shadowRoot;
    const i = this.#opts.findIndex((o) => o.value === this.#v);
    sr.querySelector(".name").textContent = this.label;
    sr.querySelector(".count").textContent = this.#opts.length ? t("kit.w.param.of", { i: i < 0 ? "–" : i + 1, n: this.#opts.length }) : "";
    const b = sr.querySelector(".val b");
    b.textContent = i < 0 ? t("kit.w.param.choose") : this.#opts[i].label;
    b.classList.toggle("none", i < 0);
    this.tile.disabled = this.disabled;
    this.tile.setAttribute("aria-label", i < 0 ? t("kit.w.param.saidNone", { label: this.label, n: this.#opts.length }) : t("kit.w.param.said", { label: this.label, value: this.#opts[i].label, i: i + 1, n: this.#opts.length }));
    this.tray.setAttribute("aria-label", this.label);
    const want = this.#opts.map((o) => `${o.value}\u0000${o.label}`).join("\u0001");
    if (this.tray.dataset.want !== want) {
      this.tray.dataset.want = want;
      this.tray.replaceChildren(...this.#opts.map((o) => { const el = document.createElement("button"); el.type = "button"; el.setAttribute("role", "option"); el.tabIndex = -1; el.dataset.v = o.value; el.textContent = o.label; return el; }));
    }
    for (const el of this.tray.children) el.setAttribute("aria-selected", el.dataset.v === this.#v ? "true" : "false");
    this.dispatchEvent(new Event("render", { bubbles: true }));
  }
}
if (!customElements.get("tc-param")) customElements.define("tc-param", TcParam);
