// <tc-compass>: which way the phone is pointing, live, from its compass. Where there is no compass
// (a desktop, or permission refused) it becomes a direction picker: drag the needle or use the
// arrow keys. Plain JavaScript.
//   <tc-compass></tc-compass>          .heading is degrees clockwise from north; fires `input`
const css = `
:host { display: inline-grid; justify-items: center; gap: 10px; --size: 220px; font-family: var(--sans, system-ui); color: var(--ink, #111); }
.rose { width: var(--size); height: var(--size); touch-action: none; border-radius: 50%; outline: none; cursor: grab; }
.rose:focus-visible { box-shadow: 0 0 0 4px var(--c3, #e0a800); }
svg { width: 100%; height: 100%; display: block; }
.ring { fill: var(--sheet, #fff); stroke: var(--ink, #111); stroke-width: 2.5; }
.deg { stroke: var(--mute, #667); stroke-width: 1.2; }
.deg.major { stroke: var(--ink, #111); stroke-width: 2.4; }
.card { font: 700 13px var(--sans, system-ui); fill: var(--ink, #111); text-anchor: middle; dominant-baseline: central; }
.card.n { fill: var(--alert, #b3261e); }
.needle path:first-child { fill: var(--alert, #b3261e); }
.needle path:last-child { fill: var(--ink2, #333); }
.hub { fill: var(--sheet, #fff); stroke: var(--ink, #111); stroke-width: 2; }
.read { font: 700 30px/1 var(--disp, var(--sans, system-ui)); font-variant-numeric: tabular-nums; }
.read small { font: 600 18px var(--sans, system-ui); color: var(--mute, #667); margin-left: 6px; }
.note { font: 15px/1.4 var(--sans, system-ui); color: var(--mute, #667); text-align: center; max-width: 30ch; margin: 0; }
button { min-height: 44px; padding: 8px 16px; font: 600 16px var(--sans, system-ui); border-radius: 4px; cursor: pointer;
         background: var(--ink, #111); color: var(--sheet, #fff); border: 1.5px solid var(--ink, #111); }
button[hidden] { display: none; }
button:focus-visible { outline: 3px solid var(--c3, #e0a800); outline-offset: 2px; }   /* Every button shows focus */
button:active:not(:disabled) { transform: translateY(1px); }
`;
import { t, onLang } from "../lib/copy.ts";

// the sixteen points, as keys: kit.w.abbr.<p> is the short name on the dial ("NNE"), kit.w.dir.<p> the spoken one
const POINTS = ["n", "nne", "ne", "ene", "e", "ese", "se", "sse", "s", "ssw", "sw", "wsw", "w", "wnw", "nw", "nnw"];

class TcCompass extends HTMLElement {
  #h = NaN; #shown = 0; #raf = 0; #live = false; #off = null; #say = null; #offLang = null;
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    let ticks = "";
    for (let d = 0; d < 360; d += 10) {
      const a = (d * Math.PI) / 180, major = d % 90 === 0, r0 = major ? 38 : 42;
      ticks += `<line class="deg${major ? " major" : ""}" x1="${50 + r0 * Math.sin(a)}" y1="${50 - r0 * Math.cos(a)}" x2="${50 + 47 * Math.sin(a)}" y2="${50 - 47 * Math.cos(a)}"/>`;
    }
    const card = (p, x, y) => `<text class="card${p === "n" ? " n" : ""}" data-p="${p}" x="${x}" y="${y}"></text>`;
    root.innerHTML = `<style>${css}</style>
      <div class="rose" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="359">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle class="ring" cx="50" cy="50" r="48"/>
          <g class="dialface">${ticks}${card("n", 50, 20)}${card("e", 80, 50)}${card("s", 50, 80)}${card("w", 20, 50)}</g>
          <g class="needle"><path d="M50 28 L55 50 L45 50 Z"/><path d="M50 72 L55 50 L45 50 Z"/></g>
          <circle class="hub" cx="50" cy="50" r="4"/>
        </svg>
      </div>
      <div class="read" aria-hidden="true"></div>
      <button type="button" hidden></button>
      <p class="note"></p>`;
    this.rose = root.querySelector(".rose");
    const r = this.rose;
    r.addEventListener("pointerdown", (e) => { if (this.#live) return; r.setPointerCapture(e.pointerId); this.#fromPointer(e); });
    r.addEventListener("pointermove", (e) => { if (!this.#live && r.hasPointerCapture(e.pointerId)) this.#fromPointer(e); });
    r.addEventListener("keydown", (e) => {
      if (this.#live) return;
      const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 22.5, PageDown: -22.5 }[e.key];
      if (by === undefined) return;
      e.preventDefault();
      this.#set(Math.round(this.#h + (e.shiftKey ? by * 10 : by)));
    });
    root.querySelector("button").addEventListener("click", () => this.#ask());
  }
  get heading() { return Math.round(this.#h) % 360; }
  set heading(v) { this.#set(Number(v)); }
  connectedCallback() {
    this.#offLang = onLang(() => this.#words());
    this.#words();
    this.#set(Number(this.getAttribute("heading") ?? 0));
    const DOE = window.DeviceOrientationEvent;
    const btn = this.shadowRoot.querySelector("button");
    if (DOE && typeof DOE.requestPermission === "function") { btn.hidden = false; this.#note("tap"); }
    else if (DOE) this.#listen();
    else this.#note("none");
    this.#loop();
  }
  disconnectedCallback() { this.#off?.(); this.#offLang?.(); this.#offLang = null; cancelAnimationFrame(this.#raf); }

  async #ask() {   // iOS: motion access needs a tap and a yes
    try { if ((await window.DeviceOrientationEvent.requestPermission()) === "granted") { this.shadowRoot.querySelector("button").hidden = true; this.#listen(); return; } } catch { /* refused */ }
    this.#note("denied");
  }
  #listen() {
    const on = (e) => {
      let h = typeof e.webkitCompassHeading === "number" ? e.webkitCompassHeading : e.absolute && e.alpha != null ? 360 - e.alpha : null;
      if (h == null) return;
      h = (h + (screen.orientation?.angle ?? 0)) % 360;
      if (!this.#live) { this.#live = true; this.#note("live"); }
      this.#set(h);
    };
    const type = "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
    window.addEventListener(type, on);
    this.#off = () => window.removeEventListener(type, on);
    setTimeout(() => { if (!this.#live) this.#note("noReading"); }, 1500);
  }
  #fromPointer(e) {
    const b = this.rose.getBoundingClientRect();
    this.#set((Math.atan2(e.clientX - b.left - b.width / 2, -(e.clientY - b.top - b.height / 2)) * 180) / Math.PI);
  }
  #set(h) {
    h = ((h % 360) + 360) % 360;
    if (Math.round(h) === Math.round(this.#h)) { this.#h = h; return; }
    this.#h = h;
    this.#read();
    this.dispatchEvent(new Event("input", { bubbles: true }));
  }
  /** the heading in words: on the dial and to a screen reader */
  #read() {
    if (Number.isNaN(this.#h)) return;
    const d = this.heading, p = POINTS[Math.round(d / 22.5) % 16];
    this.shadowRoot.querySelector(".read").innerHTML = `${d}°<small>${t(`kit.w.abbr.${p}`)}</small>`;
    this.rose.setAttribute("aria-valuenow", d);
    this.rose.setAttribute("aria-valuetext", t("kit.w.compass.said", { d, dir: t(`kit.w.dir.${p}`) }));
  }
  /** every word on it, in the reader's language (again when the language changes) */
  #words() {
    const r = this.shadowRoot;
    this.rose.setAttribute("aria-label", t("kit.w.compass.label"));
    for (const c of r.querySelectorAll(".card")) c.textContent = t(`kit.w.abbr.${c.dataset.p}`);
    r.querySelector("button").textContent = t("kit.w.compass.ask");
    if (this.#say) this.#note(this.#say);
    this.#read();
  }
  // the needle eases toward the heading the short way round, so a noisy compass does not jitter
  #loop() {
    const step = () => {
      let diff = ((this.#h - this.#shown + 540) % 360) - 180;
      if (!matchMedia("(prefers-reduced-motion: reduce)").matches) diff *= 0.2;
      this.#shown = (this.#shown + diff + 360) % 360;
      this.shadowRoot.querySelector(".needle").setAttribute("transform", `rotate(${this.#shown} 50 50)`);
      this.#raf = requestAnimationFrame(step);
    };
    this.#raf = requestAnimationFrame(step);
  }
  #note(k) { this.#say = k; this.shadowRoot.querySelector(".note").textContent = t(`kit.w.compass.${k}`); }
}
if (!customElements.get("tc-compass")) customElements.define("tc-compass", TcCompass);
