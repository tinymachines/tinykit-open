// <tc-dial>: a rotary knob for a number. Plain JavaScript, no framework: it works in the app, a kiosk
// or a bare page. Drag round it, turn the mouse wheel while it has focus, or use the arrow keys
// (Page Up/Down for tens, Home/End for the ends). It is a slider to a screen reader.
//   <tc-dial min="1" max="365" value="90" step="1" label="Window" unit="days"></tc-dial>
// Fires `input` while turning and `change` when let go; read `.value`.
const css = `
:host { display: inline-grid; justify-items: center; gap: 6px; --size: 180px; font-family: var(--sans, system-ui); color: var(--ink, #111); }
.dial { position: relative; width: var(--size); height: var(--size); touch-action: none; cursor: grab; border-radius: 50%; outline: none; }
.dial:active { cursor: grabbing; }
.dial:focus-visible { box-shadow: 0 0 0 4px var(--c3, #e0a800); }
svg { width: 100%; height: 100%; display: block; }
.track { fill: none; stroke: var(--line, #ccd); stroke-width: 10; stroke-linecap: round; }
.arc { fill: none; stroke: var(--series1, #2f55a4); stroke-width: 10; stroke-linecap: round; }
.knob { fill: var(--sheet, #fff); stroke: var(--ink, #111); stroke-width: 3; }
.tick { stroke: var(--mute, #667); stroke-width: 2; }
.read { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; pointer-events: none; }
.read b { font: 700 calc(var(--size) * .24)/1 var(--disp, var(--sans, system-ui)); font-variant-numeric: tabular-nums; }
/* the unit, at 9% of the knob but never under 11px (on a phone's 79px knob 9% is 7px, and the unit is all that tells
   From, 40 Hz, from To, 16 kHz) */
.read small { font: 600 max(11px, calc(var(--size) * .09))/1.2 var(--sans, system-ui); color: var(--mute, #667); }
.label { font: 600 16px var(--sans, system-ui); color: var(--ink2, #333); }
`;
import { t, onLang, lang } from "../lib/copy.ts";

const loc = () => (lang() === "en" ? "en-US" : lang());
const START = 135, SWEEP = 270, R = 48;
const pt = (deg, r = R) => [60 + r * Math.cos((deg * Math.PI) / 180), 60 + r * Math.sin((deg * Math.PI) / 180)];
function arc(f) {
  if (f <= 0) return "";
  const [x0, y0] = pt(START), [x1, y1] = pt(START + SWEEP * f);
  return `M${x0},${y0} A${R},${R} 0 ${SWEEP * f > 180 ? 1 : 0} 1 ${x1},${y1}`;
}

class TcDial extends HTMLElement {
  static observedAttributes = ["min", "max", "step", "value", "label", "unit"];
  #v = 0; #given = false; #offLang = null;
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    const ticks = Array.from({ length: 11 }, (_, i) => { const a = START + (SWEEP * i) / 10, [x0, y0] = pt(a, 58), [x1, y1] = pt(a, 55); return `<line class="tick" x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}"/>`; }).join("");
    root.innerHTML = `<style>${css}</style>
      <div class="dial" part="dial" role="slider" tabindex="0">
        <svg viewBox="-2 -2 124 124" aria-hidden="true">${ticks}<path class="track" d="${arc(1)}"/><path class="arc"/><circle class="knob" r="8"/></svg>
        <div class="read" aria-hidden="true"><b></b><small></small></div>
      </div><span class="label" aria-hidden="true"></span>`;
    this.dial = root.querySelector(".dial");
    const d = this.dial;
    d.addEventListener("pointerdown", (e) => { d.setPointerCapture(e.pointerId); this.#fromPointer(e); });
    d.addEventListener("pointermove", (e) => { if (d.hasPointerCapture(e.pointerId)) this.#fromPointer(e); });
    d.addEventListener("pointerup", () => this.#emit("change"));
    d.addEventListener("keydown", (e) => {
      const s = this.step, big = Math.max(s, (this.max - this.min) / 10);
      const by = { ArrowUp: s, ArrowRight: s, ArrowDown: -s, ArrowLeft: -s, PageUp: big, PageDown: -big }[e.key];
      if (by !== undefined) this.#set(this.#v + by);
      else if (e.key === "Home") this.#set(this.min);
      else if (e.key === "End") this.#set(this.max);
      else return;
      e.preventDefault();
      this.#emit("change");
    });
    d.addEventListener("wheel", (e) => {
      if (this.shadowRoot.activeElement !== d) return;   // never hijack a page scroll
      e.preventDefault();
      this.#set(this.#v + (e.deltaY < 0 ? this.step : -this.step));
      this.#emit("change");
    }, { passive: false });
  }
  // setters too: React 19 sets a custom element's props as properties when they exist
  get min() { return Number(this.getAttribute("min") ?? 0); }
  set min(v) { this.setAttribute("min", v); }
  get max() { return Number(this.getAttribute("max") ?? 100); }
  set max(v) { this.setAttribute("max", v); }
  get step() { return Number(this.getAttribute("step") ?? 1); }
  set step(v) { this.setAttribute("step", v); }
  get value() { return this.#v; }
  set value(v) { this.#given = true; this.#set(Number(v), false); }
  // a value set as a property before the element was attached (React does) is kept
  connectedCallback() { this.#offLang = onLang(() => this.#draw()); if (!this.#given) this.#set(Number(this.getAttribute("value") ?? this.min), false); else this.#draw(); }
  disconnectedCallback() { this.#offLang?.(); this.#offLang = null; }
  attributeChangedCallback(name) { if (name === "value") this.#set(Number(this.getAttribute("value")), false); else this.#draw(); }

  #fromPointer(e) {
    const r = this.dial.getBoundingClientRect();
    const deg = (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) / Math.PI;
    let rel = (deg - START + 720) % 360;
    if (rel > SWEEP) rel = rel > SWEEP + (360 - SWEEP) / 2 ? 0 : SWEEP;   // the gap at the bottom: nearest end
    this.#set(this.min + (rel / SWEEP) * (this.max - this.min));
  }
  #set(v, fire = true) {
    const s = this.step, n = Math.min(this.max, Math.max(this.min, Math.round((v - this.min) / s) * s + this.min));
    const was = this.#v;
    this.#v = +n.toFixed(6);
    this.#draw();
    if (fire && this.#v !== was) {
      // a tick under the thumb at each tenth and at the ends
      const tenth = (x) => Math.floor(((x - this.min) / (this.max - this.min)) * 10);
      if (tenth(was) !== tenth(this.#v) || this.#v === this.min || this.#v === this.max) navigator.vibrate?.(6);
      this.#emit("input");
    }
  }
  #emit(type) { this.dispatchEvent(new Event(type, { bubbles: true })); }
  #draw() {
    if (!this.dial) return;
    const f = (this.#v - this.min) / (this.max - this.min || 1), unit = this.getAttribute("unit") ?? "";
    const root = this.shadowRoot;
    root.querySelector(".arc").setAttribute("d", arc(f));
    const [x, y] = pt(START + SWEEP * f);
    root.querySelector(".knob").setAttribute("cx", x);
    root.querySelector(".knob").setAttribute("cy", y);
    root.querySelector(".read b").textContent = this.#v.toLocaleString(loc());
    root.querySelector(".read small").textContent = unit;
    root.querySelector(".label").textContent = this.getAttribute("label") ?? "";
    const d = this.dial;
    d.setAttribute("aria-label", this.getAttribute("label") ?? t("kit.w.dial.value"));
    d.setAttribute("aria-valuemin", this.min);
    d.setAttribute("aria-valuemax", this.max);
    d.setAttribute("aria-valuenow", this.#v);
    d.setAttribute("aria-valuetext", `${this.#v.toLocaleString(loc())} ${unit}`.trim());
  }
}
if (!customElements.get("tc-dial")) customElements.define("tc-dial", TcDial);
