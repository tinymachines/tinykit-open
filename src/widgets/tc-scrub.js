// <tc-scrub>: a strip of counts per day you run your finger along. The day under the finger and its
// count read out in large type above the strip, so a phone reader never has to aim at a thin bar.
// Arrow keys step a day, Page Up/Down a week, Home/End the ends. Plain JavaScript.
//   const s = document.querySelector("tc-scrub");
//   s.data = [{ t: "2026-06-01", v: 3 }, ...];     one-many: <tc-scrub one="tornado" many="tornadoes">
// format="clock" counts along a recording instead: `t` is a bin's start in seconds, `bin` its width (60 by default),
// `end` the recording's true length for the right end label; the read-out says "0:00 to 0:59" and a screen reader hears
// "0 seconds to 59 seconds". The rule: a bin reads from its start to its last whole second (start + bin - 1), capped at
// `end`; the right end label is clock(end), or the last bin's start plus `bin` when `end` is absent. The default label
// ("Time" in clock format, "Day" otherwise) follows a change of format; a `label` attribute wins. `page` is the Page Up/Down step (7 by default). Setting `.index` moves the cursor without
// firing anything, so a page following a time causes no echo.
//   <tc-scrub format="clock" bin="60" end="382" page="5" one="hit" many="hits">
// Fires `input` with detail { index, t, v }.
import { clock, spoken } from "../lib/clock.ts";
import { t, onLang, lang } from "../lib/copy.ts";

const css = `
:host { display: block; font-family: var(--sans, system-ui); color: var(--ink, #111); }
.read { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; min-height: 44px; margin: 0 0 8px; }
.read b { font: 700 30px/1 var(--disp, var(--sans, system-ui)); font-variant-numeric: tabular-nums; }
.read span { font: 600 18px var(--sans, system-ui); color: var(--ink2, #333); }
.strip { position: relative; height: 96px; touch-action: none; cursor: crosshair; outline: none; border-radius: 4px; }
.strip:focus-visible { box-shadow: 0 0 0 4px var(--c3, #e0a800); }
svg { width: 100%; height: 100%; display: block; }
rect { fill: var(--series1, #2f55a4); }
rect.none { fill: var(--line, #ccd); }
rect.on { fill: var(--ink, #111); }
.cursor { stroke: var(--ink, #111); stroke-width: 2; vector-effect: non-scaling-stroke; }
.ends { display: flex; justify-content: space-between; font: 14px var(--sans, system-ui); color: var(--mute, #667); margin-top: 4px; }
`;
const loc = () => (lang() === "en" ? "en-US" : lang());
const day = (d) => new Date(d + "T12:00:00Z").toLocaleDateString(loc(), { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

class TcScrub extends HTMLElement {
  static observedAttributes = ["format", "bin", "end", "label"];
  #data = []; #i = -1; #offLang = null;
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${css}</style><div class="read" aria-hidden="true"></div>
      <div class="strip" role="slider" tabindex="0" aria-valuemin="0"><svg preserveAspectRatio="none" aria-hidden="true"></svg></div>
      <div class="ends" aria-hidden="true"><span></span><span></span></div>`;
    this.strip = root.querySelector(".strip");
    const s = this.strip;
    s.addEventListener("pointerdown", (e) => { s.setPointerCapture(e.pointerId); this.#fromPointer(e); });
    s.addEventListener("pointermove", (e) => { if (s.hasPointerCapture(e.pointerId) || e.pointerType === "mouse") this.#fromPointer(e); });
    s.addEventListener("keydown", (e) => {
      const n = this.#data.length;
      const to = { ArrowRight: this.#i + 1, ArrowUp: this.#i + 1, ArrowLeft: this.#i - 1, ArrowDown: this.#i - 1, PageUp: this.#i + this.#page, PageDown: this.#i - this.#page, Home: 0, End: n - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      this.#pick(Math.max(0, Math.min(n - 1, to)));
    });
  }
  get data() { return this.#data; }
  /** the bin under the cursor; setting it moves the cursor and fires nothing */
  get index() { return this.#i; }
  set index(i) { const n = this.#data.length; if (n && Number.isFinite(+i)) this.#pick(Math.max(0, Math.min(n - 1, Math.floor(+i))), false); }
  set data(d) { this.#data = Array.isArray(d) ? d : []; this.#draw(); this.#pick(this.#data.length - 1, false); }
  connectedCallback() {
    const raw = this.getAttribute("data");
    if (raw && !this.#data.length) try { this.data = JSON.parse(raw); } catch { /* not JSON */ }
    this.#label();
    this.#offLang = onLang(() => this.attributeChangedCallback());
  }
  disconnectedCallback() { this.#offLang?.(); this.#offLang = null; }
  attributeChangedCallback() {
    this.#label();
    if (this.#data.length) { const i = this.#i; this.#draw(); this.#i = -1; this.#pick(i, false); }
  }
  #label() { this.strip.setAttribute("aria-label", this.getAttribute("label") ?? t(this.#clock ? "kit.w.scrub.time" : "kit.w.scrub.day")); }
  get #clock() { return this.getAttribute("format") === "clock"; }
  #num(name, dflt) { const n = Number(this.getAttribute(name)); return this.hasAttribute(name) && Number.isFinite(n) && n > 0 ? n : dflt; }
  get #page() { return Math.max(1, Math.floor(this.#num("page", 7))); }
  /** a bin's last second: its width on, or the recording's end if that comes first */
  #last(t) { const end = this.#num("end", Infinity); return Math.max(t, Math.min(t + this.#num("bin", 60) - 1, end)); }
  /** what a bin is called on screen (said: false) or to a screen reader (said: true) */
  #fmt(at, said = false) {
    if (!this.#clock) return day(at);
    const f = said ? spoken : clock;
    return t("kit.w.scrub.span", { from: f(at), to: f(this.#last(at)) });
  }
  #fromPointer(e) {
    const b = this.strip.getBoundingClientRect(), n = this.#data.length;
    if (n) this.#pick(Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - b.left) / b.width) * n))));
  }
  #draw() {
    const d = this.#data, n = d.length, max = Math.max(1, ...d.map((x) => x.v));
    const svg = this.shadowRoot.querySelector("svg");
    svg.setAttribute("viewBox", `0 0 ${n} 100`);
    const gap = n > 200 ? 0 : 0.15;   // a hair between bars while there is room for one
    svg.innerHTML = d.map((x, i) => `<rect x="${i + gap / 2}" width="${1 - gap}" y="${x.v ? 100 - (100 * x.v) / max : 97}" height="${x.v ? (100 * x.v) / max : 3}" class="${x.v ? "" : "none"}"/>`).join("")
      + `<line class="cursor" x1="0" x2="0" y1="0" y2="100"/>`;
    const [a, b] = this.shadowRoot.querySelectorAll(".ends span");
    if (this.#clock) {
      a.textContent = n ? clock(d[0].t) : "";
      b.textContent = n ? clock(this.#num("end", d[n - 1].t + this.#num("bin", 60))) : "";
    } else { a.textContent = n ? day(d[0].t) : ""; b.textContent = n ? day(d[n - 1].t) : ""; }
    this.strip.setAttribute("aria-valuemax", Math.max(0, n - 1));
  }
  #pick(i, fire = true) {
    if (i < 0 || i === this.#i && fire) return;
    const root = this.shadowRoot, rects = root.querySelectorAll("rect");
    rects[this.#i]?.classList.remove("on");
    this.#i = i;
    const x = this.#data[i];
    if (!x) { root.querySelector(".read").textContent = ""; return; }
    rects[i]?.classList.add("on");
    root.querySelector(".cursor").setAttribute("x1", i + 0.5);
    root.querySelector(".cursor").setAttribute("x2", i + 0.5);
    const word = x.v === 1 ? this.getAttribute("one") ?? "" : this.getAttribute("many") ?? "";
    root.querySelector(".read").innerHTML = `<b>${x.v.toLocaleString(loc())}</b><span>${word}</span><span>${this.#fmt(x.t)}</span>`;
    this.strip.setAttribute("aria-valuenow", i);
    this.strip.setAttribute("aria-valuetext", `${this.#fmt(x.t, true)}: ${x.v.toLocaleString(loc())} ${word}`.trim());
    if (fire) this.dispatchEvent(new CustomEvent("input", { bubbles: true, detail: { index: i, ...x } }));
  }
}
if (!customElements.get("tc-scrub")) customElements.define("tc-scrub", TcScrub);
