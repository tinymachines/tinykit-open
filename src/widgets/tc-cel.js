// <tc-cel>: a character that lives in a box on the page (the cel engine, widgets/cel-engine.js). It hops along the tops
// of the elements inside the box marked data-track, looks at the nearest one (or the pointer, when it is near),
// flies, or seeks them out and bumps into them. Whatever it touches carries data-cel-on while it does. A tap startles
// it; a drag carries it and letting go throws it (only its own hit circle takes the pointer: the page under the rest
// of the box still scrolls and clicks). With `tilt`, the device's tilt pulls it in flight and a shake startles it. It
// stays inside the box, moves with it as the page scrolls, rests while the box is off screen, and with reduced motion
// asked for it is drawn once, standing still, and cannot be picked up. It is decoration: aria-hidden, nothing depends
// on it. Plain JavaScript.
//
//   import oriole from "@tinymachines/kit/widgets/oriole.cel.json";
//   <tc-cel path="hop"><div data-track>…</div><div data-track>…</div></tc-cel>
//   el.character = oriole;            // or src="/birds/oriole.cel.json"
//
// Attributes: path (hop, fly or seek, as the character's file names them), vectors (draw the lines to every tracked
// element), track (which children are tracked; [data-track]), src (a character file to fetch), tilt (the device's tilt
// as gravity; iOS asks first, so call enableTilt() from a press). Properties: character, state, hits, and engine and
// bird for a page that wants the engine itself. Events, bubbling: contact and leave ({ el }), state ({ state }), tap,
// grab ({ x, y }) and release ({ vx, vy }). --tc-cel-h is the box's least height (280px).
import CelEngine from "./cel-engine.js";

const css = `:host { display: block; position: relative; min-height: var(--tc-cel-h, 280px); }`;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

class TcCel extends HTMLElement {
  static observedAttributes = ["path", "vectors", "src"];
  #def = null; #engine = null; #bird = null; #io = null; #seen = false; #mq = null;

  constructor() {
    super();
    this.attachShadow({ mode: "open" }).innerHTML = `<style>${css}</style><slot></slot>`;
    this.onMotion = () => { if (this.#engine) this.#play(); };
  }

  get character() { return this.#def; }
  set character(def) { this.#def = def; if (this.isConnected) this.#boot(); }
  get path() { return this.getAttribute("path") ?? ""; }
  set path(v) { this.setAttribute("path", v); }
  get vectors() { return this.hasAttribute("vectors"); }
  set vectors(v) { this.toggleAttribute("vectors", !!v); }
  get track() { return this.getAttribute("track") ?? "[data-track]"; }
  get engine() { return this.#engine; }
  get bird() { return this.#bird; }
  get state() { return this.#bird?.sm.name ?? ""; }
  get hits() { return this.#bird?.c.hits ?? 0; }

  connectedCallback() {
    this.#mq = matchMedia("(prefers-reduced-motion: reduce)");
    this.#mq.addEventListener("change", this.onMotion);
    if (this.#def) this.#boot();
    else if (this.hasAttribute("src")) void this.#fetch();
  }
  disconnectedCallback() { this.#mq?.removeEventListener("change", this.onMotion); this.#end(); }

  attributeChangedCallback(name, was, now) {
    if (was === now) return;
    if (name === "src" && this.isConnected && now) void this.#fetch();
    if (!this.#bird) return;
    if (name === "path") this.#setPath(now);
    if (name === "vectors") this.#engine.showVectors = now != null;
    if (still()) this.#engine.frame(0);
  }

  async #fetch() {
    const src = this.getAttribute("src");
    try { const r = await fetch(src); if (r.ok) this.character = await r.json(); } catch { /* no character, no bird */ }
  }

  #setPath(name) {
    const b = this.#bird;
    if (!name || !b.def.paths[name]) return;
    // leaving the ground: a little lift, so flight does not start flat along the floor
    if (b.pathName === "hop" && name !== "hop" && Math.abs(b.c.vy) < 0.1) b.c.vy = -0.9;
    b.setPath(name);
  }

  #boot() {
    this.#end();
    const def = this.#def;
    if (!def) return;
    const engine = new CelEngine({ track: this.track, root: this, viewport: this, vectors: this.vectors });
    const r = this.getBoundingClientRect(), z = engine.env.zoom || 1;     // the box in the overlay's pixels (a CSS zoom above it)
    const bird = engine.spawn(def, { x: (r.left + Math.min(80, r.width / 4)) / z, y: (r.top + r.height / 2) / z });
    const say = (type, detail) => this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
    bird.on("contact", (el) => { el.setAttribute("data-cel-on", ""); say("contact", { el }); });
    bird.on("leave", (el) => { el.removeAttribute("data-cel-on"); say("leave", { el }); });
    bird.on("state", (state) => say("state", { state }));
    for (const ev of ["tap", "grab", "release"]) bird.on(ev, (d) => say(ev, d ?? {}));
    if (this.hasAttribute("tilt")) engine.inputs.register(CelEngine.sources.tilt());
    this.#engine = engine; this.#bird = bird;
    this.#setPath(this.path);
    // rest while the box is off screen
    this.#io = new IntersectionObserver(([e]) => { this.#seen = e.isIntersecting; this.#play(); });
    this.#io.observe(this);
    engine.frame(0);
  }

  /** Turn the tilt on (from a press: iOS asks the reader first). True when the device gives it. */
  async enableTilt() {
    const e = this.#engine;
    if (!e) return false;
    const src = e.inputs.get("tilt") ?? e.inputs.register(CelEngine.sources.tilt());
    return src.enable();
  }

  #play() {
    const e = this.#engine;
    if (!e) return;
    // standing still, it cannot be picked up either
    for (const ch of e.characters) ch.hit.style.pointerEvents = still() || ch.def.interactive === false ? "none" : "auto";
    e.env.measure();
    if (this.#seen && !still()) e.start();
    else { e.stop(); e.frame(0); }
    this.toggleAttribute("still", still());
  }

  #end() {
    this.#io?.disconnect(); this.#io = null;
    this.#engine?.destroy(); this.#engine = null; this.#bird = null;
    for (const el of this.querySelectorAll("[data-cel-on]")) el.removeAttribute("data-cel-on");
  }
}

if (!customElements.get("tc-cel")) customElements.define("tc-cel", TcCel);
