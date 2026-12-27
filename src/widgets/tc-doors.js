// <tc-doors>: the menu as doors and rooms. Plain JavaScript, a web component with no framework and
// kiosk tokens, in the manner-*.js, so it works in the app, a kiosk or a bare page.
//
// A phone never sees a long list. The panel drops from the Menu button (el.anchor), in the button's
// pressed colours and font, and shows six DOORS, each a row with one line of what is behind it. Tap a door and its ROOM slides in: the room's
// pages as big rows, grouped where there are many, with "Doors" at the top to go back. A wide screen
// shows both at once: the doors as a rail on the left, the open room on the right. A page the reader
// cannot use right now is LOCKED: still listed, greyed, with its KEY in words ("needs a GPU this
// browser can reach", "by invitation"). Nothing vanishes from the menu; the reader sees what exists and
// what it would take. Signed in or not sits at the top; Share this page at the bottom, in every view.
//
//   <tc-doors></tc-doors>
//   el.doors = [{id, title, hint, pages: [{href, title, hint?, group?, key?, me?, icon?, tint?}]}]   (doors.json)
//            icon: an image's address drawn before the page's title as a mask, in tint (a CSS colour) or the row's ink
//   el.keys = {gpu: "needs a GPU this browser can reach", invite: "by invitation", signin: "sign in first"}
//            a key named on a page but missing here is open; a key present here locks the page with that text
//   el.who = {handle: "ada"} | null;   el.signin = false (no account service: no Sign in on the top line);   el.current = location.pathname;   el.pinned = [{href, title}] (under You)
//   el.open = true | false (also the `open` attribute);   el.anchor = the Menu button
//   el.zoom = 1.3 (the text size, 0.8 to 2): the top line's − and + step it by a tenth, on every page of every app
//   el.mode = "light" | "dark" | "auto" | null: Light, Dark or Device in the sentence above Share this page, "The
//            selected theme is Light Paper", the kit's parameters-as-a-sentence (tc-params): each value bold, a press
//            opening its choices under the sentence; null:
//            the reader's own theme ("Your own")
//   el.pairs = [{id, name}] (an app's named pairs of themes; the sentence's second choice, when there are two or more)
//   el.pair = the id of the pair in force
// Every property may be set on every render of the host: a value equal to the last one draws nothing, so a press is
// never lost to a redraw between its down and its up. Events (all bubble): `pick` {href} when a page is chosen (the
// host navigates and closes), `share`,
// `signin`, `close`, `zoom` {zoom} when a text size button is pressed, `mode` {mode} when Light, Device or Dark is,
// `pair` {id} when a pair is chosen (the host applies them; the menu stays open). Escape, the Menu button again and a tap on the dim close it. Focus starts on the first
// door, or on the back row of a room; Tab is kept inside; arrow keys walk the doors and the rows.
import "./tc-params.js";

const css = `
/* The panel hangs from the Menu button (el.anchor): its top edge on the button's bottom edge, right edges
   flush, in the pressed button's own colours (brand ground, sheet ink) and its font, a size smaller, so
   button and panel read as one piece. The host takes no clicks itself: the Menu button above stays live
   (it closes), the dim below closes, the panel is the panel. Colours come from the page's tokens. */
:host { --c1: var(--menu-bg, var(--brand, #112658)); --on: var(--menu-ink, var(--sheet, #fff)); --hi: var(--menu-mark, var(--c3, #F9C310));
        --pm: var(--menu-quiet, color-mix(in srgb, var(--on) 80%, var(--c1))); --pl: color-mix(in srgb, var(--on) 22%, var(--c1));
        --ph: color-mix(in srgb, var(--on) 13%, var(--c1)); --pf: var(--sans, system-ui, sans-serif);
        --at: 54px; --ar: 18px; --hb: 63px; --sab: env(safe-area-inset-bottom, 0px);
        position: fixed; inset: 0; z-index: 30; display: none; pointer-events: none; font-family: var(--pf); }
:host([open]) { display: block; }
.dim { position: absolute; left: 0; right: 0; bottom: 0; top: var(--hb); background: rgb(22 32 43 / .35); pointer-events: auto; }
.sheet { position: absolute; top: calc(var(--at) - 1px); right: var(--ar); width: min(440px, calc(var(--vw, 100vw) - var(--ar) - 8px));
         max-height: calc(var(--vh, 100dvh) - var(--at) - 12px - var(--sab)); display: grid; grid-template-rows: auto minmax(0, 1fr) auto;
         grid-template-columns: minmax(0, 1fr); background: var(--c1); color: var(--on); border-radius: 8px 0 8px 8px;
         box-shadow: 0 14px 32px rgb(10 18 40 / .35); pointer-events: auto; transform-origin: top right; animation: drop .16s ease-out; }
@keyframes drop { from { transform: scaleY(.92); opacity: .4; } }
.top { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; padding: 6px 16px; border-bottom: 1.5px solid var(--pl); min-height: 44px; }
/* colours as one sentence: "The selected theme is [Light] [Paper]" */
/* colours as a sentence above Share this page, a fine line between: tc-params in the panel's own colours */
.look { margin: 0 0 8px; padding: 0 4px 8px; border-bottom: 1px solid var(--pl); }
.look tc-params { --ink: var(--on); --sheet: var(--c1); --mute: var(--pm); --line: var(--pl); --tint: var(--ph); --c3: var(--hi); --sans: var(--pf); }
.look tc-params::part(line) { font: 600 16px/1.6 var(--pf); color: var(--pm); }
.look tc-params[hidden] { display: none; }
.look tc-params + tc-params { display: block; margin-top: 4px; }
.top .who { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font: 600 15px/1.2 var(--pf); color: var(--pm); display: inline-flex; align-items: baseline; gap: 6px; }
@media (max-width: 440px) { .top .who span { display: none; } }
.top .who b { color: var(--on); }
.size { display: inline-flex; align-items: center; gap: 4px; flex: none; }
.size button { min-width: 44px; min-height: 44px; padding: 0 8px; font: 700 16px/1 var(--pf); color: var(--on); background: none; border: 2px solid var(--pm); border-radius: 4px; cursor: pointer; }
/* each text size button shows the letter A at the size a press gives, ink-filled */
.size button { min-width: 44px; padding: 0 6px; background: var(--on); color: var(--c1); border-color: var(--on); font-weight: 700; line-height: 1; }
@media (hover: hover) { .size button:hover:not(:disabled) { background: var(--pm); border-color: var(--pm); } }
.size button:disabled { opacity: .35; cursor: default; }
.size output { min-width: 3.4em; text-align: center; font: 600 14px/1 var(--pf); color: var(--pm); font-variant-numeric: tabular-nums; }
.top a { font: 600 16px var(--pf); color: var(--on); text-decoration: underline; text-underline-offset: 3px; padding: 6px 2px; }
.body { overflow: hidden; position: relative; min-width: 0; }
.track { display: grid; width: 200%; grid-template-columns: 50% 50%; height: 100%; transition: transform .2s ease-out; }
.track[data-view="room"] { transform: translateX(-50%); }
.doors, .room { min-width: 0; overflow-y: auto; overscroll-behavior: contain; padding: 6px 8px 8px; box-sizing: border-box; max-height: calc(var(--vh, 100dvh) - var(--at) - 130px - var(--sab)); }
.doors { display: grid; gap: 2px; align-content: start; }
.door { display: grid; grid-template-columns: 1fr auto; gap: 1px 10px; align-items: baseline; text-align: left; padding: 9px 10px; min-height: 48px; border-radius: 5px; cursor: pointer;
        background: none; color: var(--on); border: 0; border-left: 4px solid transparent; font-family: var(--pf); }
@media (hover: hover) { .door:hover { background: var(--ph); } }
.door b { font: 600 17px/1.2 var(--pf); }
.door small { grid-column: 1 / -1; font: 14px/1.3 var(--pf); color: var(--pm); }
.door i { grid-column: 2; grid-row: 1; font: 600 12px/1 var(--pf); font-style: normal; color: var(--pm); letter-spacing: .05em; text-transform: uppercase; white-space: nowrap; }
.door[aria-current="true"] { border-left-color: var(--hi); }
.door[aria-expanded="true"] { background: var(--ph); }
.room { display: none; padding: 6px 14px 10px; }
.track[data-view="room"] .room { display: block; }
.back { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 8px 0 2px; margin: 0 0 2px -4px; font: 600 15px var(--pf); color: var(--pm); background: none; border: 0; border-radius: 4px; cursor: pointer; }
.back::before { content: "‹"; font-size: 24px; line-height: 1; margin-top: -3px; }
@media (hover: hover) { .back:hover { background: var(--ph); color: var(--on); } }
.room h2 { margin: 2px 0 2px; font: 600 18px/1.2 var(--pf); color: var(--on); }
.room .hint { margin: 0 0 6px; font: 14px/1.35 var(--pf); color: var(--pm); }
.room h3 { margin: 12px 0 2px; font: 600 12px/1 var(--pf); letter-spacing: .07em; text-transform: uppercase; color: var(--pm); }
.row { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 1px 10px; padding: 8px 6px; min-height: 44px; border-top: 1px solid var(--pl); border-radius: 4px; text-decoration: none; color: var(--on); }
.row:first-of-type, h3 + .row { border-top: 0; }
.row b { grid-column: 1; grid-row: 1; font: 600 16px/1.25 var(--pf); overflow-wrap: anywhere; }
.row small { grid-column: 1; grid-row: 2; font: 14px/1.3 var(--pf); color: var(--pm); }
.row .sub { padding-left: 14px; }
.row .icon { display: inline-block; width: 1.15em; height: 1.15em; margin-right: 8px; vertical-align: -.2em; background-color: var(--tint, currentColor);
             -webkit-mask: var(--icon) center / contain no-repeat; mask: var(--icon) center / contain no-repeat; }
@media (hover: hover) { a.row:hover { background: var(--ph); } }
a.row[aria-current="page"] b { text-decoration: underline; text-decoration-color: var(--hi); text-decoration-thickness: 3px; text-underline-offset: 5px; }
.row.locked { cursor: not-allowed; }
.row.locked b { font-weight: 500; color: var(--pm); }
.row.locked small::before { content: "🔒 "; }
.row .go { grid-column: 2; grid-row: 1 / span 2; font-size: 20px; color: var(--pm); }
.foot { padding: 8px 12px 10px; border-top: 1.5px solid var(--pl); }
.foot button { width: 100%; min-height: 44px; font: 600 16px var(--pf); color: var(--on); background: none; border: 2px solid var(--pm); border-radius: 4px; cursor: pointer; }
@media (hover: hover) { .foot button:hover { background: var(--on); color: var(--c1); border-color: var(--on); } }
button:focus-visible, a:focus-visible { outline: 3px solid var(--hi); outline-offset: 1px; }
/* a phone: the top lines closer, an open room without the hint its door just gave, rows a little tighter, so more of
   the room shows before the panel scrolls */
@media (max-width: 560px) {
  .top { padding: 4px 12px; gap: 4px 8px; }
  .room { padding-top: 2px; }
  .room .hint { display: none; }
  .room h2 { margin: 0 0 4px; }
  .row { padding: 6px; }
  .foot { padding: 6px 12px 8px; }
}
@media (prefers-reduced-motion: reduce) { .sheet { animation: none; } .track { transition: none; } }
/* a wide screen: the doors as a rail on the left of the same panel, the open room beside it */
@media (min-width: 861px) {
  .sheet { width: min(780px, calc(var(--vw, 100vw) - var(--ar) - 18px)); }
  .track, .track[data-view="room"] { width: auto; grid-template-columns: 220px minmax(0, 1fr); transform: none; transition: none; }
  .doors { border-right: 1.5px solid var(--pl); }
  .door small { display: none; }
  .room, .track[data-view="room"] .room { display: block; }
  .back { display: none; }
}
`;

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// a page's icon as a span; the address is percent-escaped where it could leave url('...'), the tint where it could leave its declaration
const pct = (c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0");
const icon = (p) => p.icon ? `<span class="icon" part="icon" aria-hidden="true" style="--icon: url('${esc(String(p.icon).replace(/['()\\\s]/g, pct))}')${p.tint ? `; --tint: ${esc(String(p.tint).replace(/[;{}]/g, ""))}` : ""}"></span>` : "";

// the Menu's own words: English here; the header hands in the reader's language's from lib/copy (el.words = {...});
// the counts are functions so each language's plural forms are its own
const WORDS = {
  menu: "Menu", textSize: "Text size", smaller: "Smaller text", larger: "Larger text", textAt: (p) => `Text at ${p}%`,
  theme: "The selected theme is {mode}", themePair: "The selected theme is {mode} {pair}", lightOrDark: "Light or dark", colours: "Colours",
  light: "Light", dark: "Dark", device: "Device", own: "Your own", share: "Share this page", signin: "Sign in", signinWhy: "to keep what you build",
  doors: "Doors", pages: (n) => `${n} page${n === 1 ? "" : "s"}`, open: (o, n) => `${o} of ${n} open`, language: "The language is {lang}", languageLabel: "Language",
};
export class TcDoors extends HTMLElement {
  #w = WORDS; #langs = []; #lang = null;
  #zoom = 1; #mode = null; #pairs = []; #pair = null; #doors = []; #keys = {}; #who = null; #signin = true; #current = "/"; #pinned = []; #room = null; #prev = null;
  /** The Menu button the panel hangs from; without one it sits at the top right. */
  anchor = null;
  #onResize = () => { if (this.open) this.#place(); };
  static get observedAttributes() { return ["open"]; }
  constructor() {
    super();
    const r = this.attachShadow({ mode: "open" });
    r.innerHTML = `<style>${css}</style><div class="dim" part="dim"></div>
      <div class="sheet" role="dialog" aria-modal="true" aria-label="Menu" part="sheet">
        <div class="top"><span class="who"></span>
          <div class="size" role="group" aria-label="Text size"><button type="button" class="smaller" aria-label="Smaller text">A</button><output aria-live="polite"></output><button type="button" class="larger" aria-label="Larger text">A</button></div></div>
        <div class="body"><div class="track" data-view="doors"><div class="doors" role="list"></div><div class="room"></div></div></div>
        <div class="foot"><div class="look"><tc-params class="theme" template="The selected theme is {mode}"><tc-param name="mode" label="Light or dark"></tc-param></tc-params><tc-params class="lang" template="The language is {lang}" hidden><tc-param name="lang" label="Language"></tc-param></tc-params></div><button type="button" class="share">Share this page</button></div>
      </div>`;
    this.$ = (s) => r.querySelector(s);
    this.$(".dim").addEventListener("click", () => this.close());
    this.$(".share").addEventListener("click", () => { this.dispatchEvent(new Event("share", { bubbles: true })); this.close(); });
    for (const [cls, by] of [["smaller", -0.1], ["larger", 0.1]]) this.$("." + cls).addEventListener("click", () => {
      const zoom = Math.min(2, Math.max(0.8, Math.round((this.#zoom + by) * 10) / 10));
      if (zoom !== this.#zoom) { this.zoom = zoom; this.dispatchEvent(new CustomEvent("zoom", { bubbles: true, detail: { zoom } })); }
    });
    // a pick in the sentence: the tile fires change, bubbling, with itself as the target
    this.$(".look").addEventListener("change", (e) => {
      const t = e.target, name = t.getAttribute?.("name"), v = t.value;
      if (!v) return;
      if (name === "mode") { this.mode = v; this.dispatchEvent(new CustomEvent("mode", { bubbles: true, detail: { mode: v } })); }
      if (name === "pair") { this.pair = v; this.dispatchEvent(new CustomEvent("pair", { bubbles: true, detail: { id: v } })); }
      if (name === "lang") { this.language = v; this.dispatchEvent(new CustomEvent("lang", { bubbles: true, detail: { lang: v } })); }
    });
    r.addEventListener("keydown", (e) => this.#key(e));
    // the slide is a transform; nothing may scroll the track sideways (a focus would)
    this.$(".body").addEventListener("scroll", () => { this.$(".body").scrollLeft = 0; });
  }
  attributeChangedCallback(n, _o, v) { if (n === "open" && this.isConnected) v == null ? this.#closed() : this.#opened(); }
  connectedCallback() { this.zoom = this.#zoom; this.mode = this.#mode; this.#drawPairs(); this.#render(); addEventListener("resize", this.#onResize); if (this.open) this.#opened(); }
  disconnectedCallback() { removeEventListener("resize", this.#onResize); }
  get open() { return this.hasAttribute("open"); }
  set open(v) { v ? this.setAttribute("open", "") : this.removeAttribute("open"); }
  /** A value equal to the one before draws nothing (the host sets them all on each of its renders). */
  #same(name, v) { const k = JSON.stringify(v ?? null); if (this.#was[name] === k) return true; this.#was[name] = k; return false; }
  #was = {};
  get doors() { return this.#doors; }  set doors(v) { if (this.#same("doors", v)) return; this.#doors = v ?? []; this.#render(); }
  get keys() { return this.#keys; }    set keys(v) { if (this.#same("keys", v)) return; this.#keys = v ?? {}; this.#render(); }
  get who() { return this.#who; }      set who(v) { if (this.#same("who", v)) return; this.#who = v; this.#render(); }
  /** false: the app has no account service, so the top line offers no sign-in (defineApp: accounts) */
  get signin() { return this.#signin; } set signin(v) { if (this.#same("signin", v)) return; this.#signin = v !== false; this.#render(); }
  get current() { return this.#current; } set current(v) { if (this.#same("current", v)) return; this.#current = v ?? "/"; this.#render(); }
  /** The text size in force, 0.8 to 2: shown between the two A buttons, each disabled at its end. */
  get zoom() { return this.#zoom; }
  set zoom(v) {
    const n = Number(v), was = this.#zoom; this.#zoom = Number.isFinite(n) ? Math.min(2, Math.max(0.8, Math.round(n * 10) / 10)) : 1;
    // a new text size with the Menu open (its own minus and plus): placed again once the page has taken the new zoom, or
    // it is left where the old size put it, off the left edge or too narrow
    if (this.#zoom !== was && this.open) requestAnimationFrame(() => this.#place());
    if (!this.shadowRoot) return;
    this.$(".size output").textContent = `${Math.round(this.#zoom * 100)}%`;
    this.$(".smaller").disabled = this.#zoom <= 0.8; this.$(".larger").disabled = this.#zoom >= 2;
    // the letter at the size a press gives: the panel is under the page's zoom too, so BASE * target / now shows at
    // BASE * target on screen
    for (const [b, by] of [[this.$(".smaller"), -0.1], [this.$(".larger"), 0.1]]) {
      const to = Math.round((this.#zoom + by) * 10) / 10;
      b.style.fontSize = `${(20 * Math.max(to, 0.5)) / this.#zoom}px`;
      b.title = this.#w.textAt(Math.round(to * 100));
    }
  }
  /** Which of Light, Device and Dark is pressed; null when the reader's theme is another one. */
  get mode() { return this.#mode; }
  set mode(v) {
    this.#mode = ["light", "dark", "auto"].includes(v) ? v : null;
    const tile = this.shadowRoot?.querySelector('tc-param[name="mode"]');
    if (!tile) return;
    const w = this.#w, opts = `light=${w.light}|dark=${w.dark}|auto=${w.device}` + (this.#mode ? "" : `|=${w.own}`);
    if (tile.getAttribute("options") !== opts) tile.setAttribute("options", opts);
    if (tile.value !== (this.#mode ?? "")) tile.value = this.#mode ?? "";
  }
  /** The Menu's words in the reader's language ({...WORDS}, lib/copy's): a partial set keeps English for the rest. */
  get words() { return this.#w; }
  set words(v) {
    const w = { ...WORDS, ...(v ?? {}) };
    if (JSON.stringify(w, (k, x) => (typeof x === "function" ? String(x(2, 3)) : x)) === JSON.stringify(this.#w, (k, x) => (typeof x === "function" ? String(x(2, 3)) : x))) return;
    this.#w = w;
    if (!this.shadowRoot) return;
    const sheet = this.$(".sheet"); sheet.setAttribute("aria-label", w.menu);
    this.$(".size").setAttribute("aria-label", w.textSize); this.$(".smaller").setAttribute("aria-label", w.smaller); this.$(".larger").setAttribute("aria-label", w.larger);
    this.$(".look tc-param[name=mode]").setAttribute("label", w.lightOrDark); this.$(".share").textContent = w.share;
    const lp = this.$(".look tc-params.lang"); lp.setAttribute("template", w.language); lp.querySelector("tc-param").setAttribute("label", w.languageLabel);
    this.zoom = this.#zoom; this.mode = this.#mode; this.#drawPairs(); this.#render();
  }
  /** The languages the app offers, [{id, name}] (el.languages), and the one in use (el.language; not `lang`, the
   *  element's own attribute): a second sentence when there are two or more. */
  get languages() { return this.#langs; }
  set languages(v) { this.#langs = Array.isArray(v) ? v : []; this.#drawLang(); }
  get language() { return this.#lang; }
  set language(v) { this.#lang = v ?? null; this.#drawLang(); }
  #drawLang() {
    const params = this.shadowRoot?.querySelector(".look tc-params.lang");
    if (!params) return;
    params.hidden = this.#langs.length < 2;
    const tile = params.querySelector("tc-param");
    const opts = this.#langs.map((l) => `${l.id}=${l.name}`).join("|");
    if (tile.getAttribute("options") !== opts) tile.setAttribute("options", opts);
    if (this.#lang && tile.value !== this.#lang) tile.value = this.#lang;
  }
  /** The app's named pairs of themes, [{id, name}]: a row of them when there are two or more. */
  get pairs() { return this.#pairs; }
  set pairs(v) { this.#pairs = Array.isArray(v) ? v : []; this.#drawPairs(); }
  get pair() { return this.#pair; }
  set pair(v) { this.#pair = v ?? null; this.#drawPairs(); }
  #drawPairs() {
    const params = this.shadowRoot?.querySelector(".look tc-params.theme");
    if (!params) return;
    let tile = params.querySelector('tc-param[name="pair"]');
    if (this.#pairs.length < 2) {   // one pair (Paper and Night unless the app names more): no second choice to make
      tile?.remove();
      if (params.getAttribute("template") !== this.#w.theme) params.setAttribute("template", this.#w.theme);
      return;
    }
    if (!tile) { tile = document.createElement("tc-param"); tile.setAttribute("name", "pair"); params.append(tile); }
    if (tile.getAttribute("label") !== this.#w.colours) tile.setAttribute("label", this.#w.colours);
    const opts = this.#pairs.map((p) => `${p.id}=${p.name}`).join("|");
    if (tile.getAttribute("options") !== opts) tile.setAttribute("options", opts);   // only when the list changes, so an open choice is never pulled away
    if (this.#pair && tile.value !== this.#pair) tile.value = this.#pair;
    if (params.getAttribute("template") !== this.#w.themePair) params.setAttribute("template", this.#w.themePair);
  }
  get pinned() { return this.#pinned; } set pinned(v) { if (this.#same("pinned", v)) return; this.#pinned = v ?? []; this.#render(); }
  /** The door that holds the current page, or the first. */
  get currentDoor() { return this.#doors.find((d) => d.pages.some((p) => p.href === this.#current)) ?? this.#doors[0]; }
  close() { this.open = false; this.dispatchEvent(new Event("close", { bubbles: true })); }
  /** Open a room by door id; null for the doors. */
  show(id) {
    this.#room = id;
    const wide = matchMedia("(min-width: 861px)").matches;
    if (wide && !id) this.#room = this.currentDoor?.id ?? null;
    this.#render();
    this.$(".track").dataset.view = this.#room && !wide ? "room" : "doors";
    if (wide) this.$(".track").dataset.view = "doors";
    // focus without the browser's own scroll: it would drag the hidden overflow sideways and leave the room half off-screen
    queueMicrotask(() => { (this.#room && !wide ? this.$(".back") : this.$(".door"))?.focus({ preventScroll: true }); this.$(".body").scrollLeft = 0; });
  }

  #opened() { this.#prev = document.activeElement; this.#place(); this.show(null); }
  /** Where the anchor is now: the panel's top and right edge, the header's foot for the dim, and the room there is.
   *  All in this element's own pixels: under the reader's text size (body zoom) a CSS pixel here is `zoom` screen
   *  pixels, so a measured edge is divided by it, and 100vw would be the screen's width times the zoom (the panel ran
   * off the left at 110%, an app found); --vw and --vh are the room in our pixels, the scrollbar left out. */
  #place() {
    const r = this.anchor?.getBoundingClientRect?.();
    if (!r) return;
    // the room is this element's own box (fixed, the whole viewport less any scrollbar), in screen pixels
    const z = this.currentCSSZoom || 1, box = this.getBoundingClientRect(), cw = box.width || document.documentElement.clientWidth;
    const head = this.anchor.closest?.("header")?.getBoundingClientRect?.();
    this.style.setProperty("--at", `${r.bottom / z}px`);
    this.style.setProperty("--ar", `${Math.max(0, box.left + cw - r.right) / z}px`);
    this.style.setProperty("--hb", `${(head ? head.bottom : r.bottom) / z}px`);
    this.style.setProperty("--vw", `${cw / z}px`);
    this.style.setProperty("--vh", `${(window.visualViewport?.height ?? innerHeight) / z}px`);
  }
  #closed() { this.#prev?.focus?.(); }
  #lock(p) { return p.key ? (p.key.split("+").map((k) => this.#keys[k]).filter(Boolean).join("; ") || null) : null; }
  #render() {
    if (!this.shadowRoot) return;
    const who = this.$(".who");
    who.innerHTML = this.#who ? `<b>@${esc(this.#who.handle)}</b>` : this.#signin ? `<a href="#signin" class="signin">${esc(this.#w.signin)}</a><span>${esc(this.#w.signinWhy)}</span>` : "";
    who.querySelector(".signin")?.addEventListener("click", (e) => { e.preventDefault(); this.dispatchEvent(new Event("signin", { bubbles: true })); this.close(); });
    const curDoor = this.currentDoor;
    this.$(".doors").innerHTML = this.#doors.map((d) => {
      const locked = d.pages.filter((p) => this.#lock(p)).length;
      const n = d.pages.length + (d.id === "you" ? this.#pinned.length : 0);
      const count = locked ? this.#w.open(n - locked, n) : this.#w.pages(n);
      return `<button type="button" class="door" role="listitem" data-id="${esc(d.id)}" aria-current="${d === curDoor}" aria-expanded="${this.#room === d.id}">
        <b>${esc(d.title)}</b><small>${esc(d.hint)}</small><i>${count}</i></button>`;
    }).join("");
    for (const b of this.shadowRoot.querySelectorAll(".door")) b.addEventListener("click", () => this.show(b.dataset.id));
    const d = this.#doors.find((x) => x.id === this.#room);
    const room = this.$(".room");
    if (!d) { room.innerHTML = ""; return; }
    let h = `<button type="button" class="back">${esc(this.#w.doors)}</button><h2>${esc(d.title)}</h2><p class="hint">${esc(d.hint)}</p>`;
    let group = null;
    for (const p of d.pages) {
      if (p.group && p.group !== group) { group = p.group; h += `<h3>${esc(group)}</h3>`; }
      const lock = this.#lock(p);
      const title = p.me && this.#who ? `@${this.#who.handle}` : p.title;
      if (lock) h += `<div class="row locked" aria-disabled="true"><b>${icon(p)}${esc(title)}</b><small>${esc(lock)}</small></div>`;
      else h += `<a class="row" href="${esc(p.href)}" ${p.href === this.#current ? 'aria-current="page"' : ""}><b>${icon(p)}${esc(title)}</b>${p.hint ? `<small>${esc(p.hint)}</small>` : ""}<span class="go" aria-hidden="true">›</span></a>`;
      if (p.href === "/pages") for (const q of this.#pinned) h += `<a class="row" href="${esc(q.href)}"><b class="sub">${esc(q.title)}</b><span class="go" aria-hidden="true">›</span></a>`;
    }
    room.innerHTML = h;
    room.querySelector(".back").addEventListener("click", () => this.show(null));
    for (const a of room.querySelectorAll("a.row")) a.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;   // a new tab is the browser's
      e.preventDefault();
      this.dispatchEvent(new CustomEvent("pick", { bubbles: true, detail: { href: a.getAttribute("href") } }));
      this.close();
    });
  }
  #key(e) {
    if (e.key === "Escape") { e.preventDefault(); return this.close(); }
    const wide = matchMedia("(min-width: 861px)").matches;
    if (e.key === "Backspace" && this.#room && !wide && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) { e.preventDefault(); return this.show(null); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const list = [...this.shadowRoot.querySelectorAll(e.target.classList.contains("door") ? ".door" : "a.row, .back")];
      const i = list.indexOf(e.target);
      if (i < 0) return;
      e.preventDefault();
      list[(i + (e.key === "ArrowDown" ? 1 : list.length - 1)) % list.length].focus();
    }
    if (e.key === "Tab") {   // kept inside the sheet
      const f = [...this.shadowRoot.querySelectorAll("button, a[href]")].filter((x) => x.offsetParent !== null);
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && e.target === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && e.target === last) { e.preventDefault(); first.focus(); }
    }
  }
}
customElements.define("tc-doors", TcDoors);
