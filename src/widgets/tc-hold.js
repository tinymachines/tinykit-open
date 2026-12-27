// <tc-hold>: press and hold to confirm. For an action that cannot be undone, where a single tap is
// too easy and an "Are you sure?" box is too easy to wave through. The button fills while held;
// letting go early drains it. Space or Enter held down works the same. Plain JavaScript.
//   <tc-hold duration="1500">Hold to delete</tc-hold>
// Fires `confirm` when the hold completes.
import { t, onLang, lang } from "../lib/copy.ts";

const css = `
:host { display: inline-block; --fill: var(--alert, #b3261e); }
button { position: relative; overflow: hidden; min-height: 48px; padding: 10px 20px; border-radius: 4px; cursor: pointer;
         font: 600 17px var(--sans, system-ui); color: var(--ink, #111); background: var(--sheet, #fff);
         border: 2px solid var(--fill); touch-action: none; user-select: none; -webkit-user-select: none; }
button:focus-visible { outline: 3px solid var(--c3, #e0a800); outline-offset: 2px; }
.fill { position: absolute; inset: 0; background: var(--fill); transform-origin: left; transform: scaleX(var(--p, 0)); }
.text { position: relative; }
/* the text flips to the panels' colour where the fill has passed, so it keeps full contrast across the whole hold:
   panels on a warning is the "Warnings on panels" pair read the other way, which every theme passes (lib/theme.ts) */
.text.over { position: absolute; inset: 0; display: grid; place-items: center; color: var(--sheet, #fff); clip-path: inset(0 calc((1 - var(--p, 0)) * 100%) 0 0); }
:host([done]) button { background: var(--fill); }
:host([done]) .text { color: var(--sheet, #fff); }
`;

class TcHold extends HTMLElement {
  #p = 0; #t0 = 0; #raf = 0; #holding = false; #offLang = null;
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${css}</style><button type="button" part="button"><span class="fill"></span><span class="text"><slot></slot></span><span class="text over" aria-hidden="true"></span></button><span role="status" style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)"></span>`;
    const b = root.querySelector("button");
    this.btn = b;
    b.addEventListener("pointerdown", (e) => { b.setPointerCapture(e.pointerId); this.#start(); });
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(ev, () => this.#stop());
    b.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); this.#start(); } });
    b.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") this.#stop(); });
    b.addEventListener("contextmenu", (e) => e.preventDefault());   // a long press on a phone
    b.addEventListener("click", (e) => e.preventDefault());
  }
  connectedCallback() {
    this.shadowRoot.querySelector(".over").textContent = this.textContent.trim();
    this.#words();
    this.#offLang = onLang(() => this.#words());
  }
  disconnectedCallback() { this.#offLang?.(); this.#offLang = null; }
  #words() {
    this.btn.setAttribute("aria-description", t("kit.w.hold.how", { s: (this.duration / 1000).toLocaleString(lang() === "en" ? "en-US" : lang(), { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: false }) }));
    if (this.hasAttribute("done")) this.shadowRoot.querySelector("[role=status]").textContent = t("kit.w.hold.done");
  }
  get duration() { return Number(this.getAttribute("duration") ?? 1500); }
  set duration(v) { this.setAttribute("duration", v); }   // React 19 sets props as properties
  /** Back to the start, ready for another hold. */
  reset() { this.removeAttribute("done"); this.#p = 0; this.#paint(); }

  #start() {
    if (this.hasAttribute("done") || this.#holding) return;
    this.#holding = true;
    this.#t0 = performance.now() - this.#p * this.duration;
    navigator.vibrate?.(8);
    const tick = (now) => {
      if (!this.#holding) return;
      this.#p = Math.min(1, (now - this.#t0) / this.duration);
      this.#paint();
      if (this.#p >= 1) return this.#done();
      this.#raf = requestAnimationFrame(tick);
    };
    this.#raf = requestAnimationFrame(tick);
  }
  #stop() {
    if (!this.#holding) return;
    this.#holding = false;
    cancelAnimationFrame(this.#raf);
    // drain back at three times the fill speed
    let last = performance.now();
    const drain = (now) => {
      if (this.#holding || this.hasAttribute("done")) return;
      this.#p = Math.max(0, this.#p - ((now - last) / this.duration) * 3);
      last = now;
      this.#paint();
      if (this.#p > 0) requestAnimationFrame(drain);
    };
    requestAnimationFrame(drain);
  }
  #done() {
    this.#holding = false;
    this.setAttribute("done", "");
    navigator.vibrate?.([20, 40, 20]);
    this.shadowRoot.querySelector("[role=status]").textContent = t("kit.w.hold.done");
    this.dispatchEvent(new Event("confirm", { bubbles: true }));
  }
  #paint() { this.btn.style.setProperty("--p", this.#p); }
}
if (!customElements.get("tc-hold")) customElements.define("tc-hold", TcHold);
