// The phone's motion sensors, one widget each, in the compass's style. Plain JavaScript.
//   <tc-level></tc-level>   tilt, as a bubble level. .pitch and .roll are degrees; fires `input`.
//                           Where there is no tilt sensor it is a picker: drag the bubble or use the arrow keys.
//   <tc-gyro></tc-gyro>     how fast the phone is turning about each of its three axes, degrees a second.
//                           .rate is { spin, tip, roll, total }; fires `input`.
//   <tc-accel></tc-accel>   how hard the phone is being pushed, in g, with gravity taken out.
//                           .force is { x, y, z, push, peak, total }; fires `input`.
// Where the browser asks first (an iPhone, newer Chrome) each shows a button. Nothing is recorded or sent.
const css = `
:host { display: inline-grid; justify-items: center; gap: 10px; --size: 220px; font-family: var(--sans, system-ui); color: var(--ink, #111); }
.face { width: var(--size); height: var(--size); touch-action: none; border-radius: 50%; outline: none; }
.face[tabindex] { cursor: grab; }
.face:focus-visible { box-shadow: 0 0 0 4px var(--c3, #e0a800); }
svg { width: 100%; height: 100%; display: block; }
.ring { fill: var(--sheet, #fff); stroke: var(--ink, #111); stroke-width: 2.5; }
.guide { fill: none; stroke: var(--mute, #667); stroke-width: 1.2; }
.cross { stroke: var(--mute, #667); stroke-width: 1.2; }
.lab { font: 600 7px var(--sans, system-ui); fill: var(--mute, #667); text-anchor: start; dominant-baseline: central; }
.dot { fill: var(--alert, #b3261e); stroke: var(--sheet, #fff); stroke-width: 2; }
.dot.ok { fill: var(--c3, #138a72); }
.trail { fill: none; stroke: var(--series1, #2f55a4); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.read { font: 700 30px/1 var(--disp, var(--sans, system-ui)); font-variant-numeric: tabular-nums; }
.read small { font: 600 18px var(--sans, system-ui); color: var(--mute, #667); margin-left: 6px; }
.sub { font: 16px/1.4 var(--sans, system-ui); color: var(--ink2, #333); font-variant-numeric: tabular-nums; text-align: center; }
.note { font: 15px/1.4 var(--sans, system-ui); color: var(--mute, #667); text-align: center; max-width: 30ch; margin: 0; }
.sub:empty, .note:empty { display: none; }
.axes { display: grid; gap: 8px; width: var(--wide, 260px); }
.axis { display: grid; grid-template-columns: 1fr auto; gap: 2px 10px; font: 600 16px/1.3 var(--sans, system-ui); }
.axis output { font-variant-numeric: tabular-nums; }
.axis .bar { grid-column: 1 / -1; position: relative; height: 14px; border-radius: 7px; background: var(--line, #ccd); overflow: hidden; }
.axis .bar::after { content: ""; position: absolute; left: 50%; top: 0; bottom: 0; width: 2px; margin-left: -1px; background: var(--ink, #111); }
.axis .bar i { position: absolute; top: 0; bottom: 0; background: var(--series1, #2f55a4); }
button { min-height: 44px; padding: 8px 16px; font: 600 16px var(--sans, system-ui); border-radius: 4px; cursor: pointer;
         background: var(--ink, #111); color: var(--sheet, #fff); border: 1.5px solid var(--ink, #111); }
button[hidden] { display: none; }
button:focus-visible { outline: 3px solid var(--c3, #e0a800); outline-offset: 2px; }   /* Every button shows focus */
button:active:not(:disabled) { transform: translateY(1px); }
`;
import { t, onLang } from "../lib/copy.ts";

const G = 9.80665;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const signed = (v) => (v > 0 ? `+${v}` : `${v}`);

/** What the three share: the shadow root, the iPhone's ask-first button, one sensor event, the note. */
// Each one's words are kit.w.imu.<kind>.*: ask (the button), missing, askNote, deniedNote, liveNote and its own.
class TcImu extends HTMLElement {
  static event = "devicemotion";
  static kind = "level";
  live = false;
  #off = null; #say = null; #offLang = null;
  constructor() {
    super();
    this.attachShadow({ mode: "open" }).innerHTML = `<style>${css}</style>${this.body()}
      <div class="read" aria-hidden="true"></div><div class="sub" aria-hidden="true"></div>
      <button type="button" hidden></button><p class="note"></p>`;
    this.$ = (s) => this.shadowRoot.querySelector(s);
    this.$("button").addEventListener("click", () => this.#ask());
  }
  get #api() { return this.constructor.event === "devicemotion" ? window.DeviceMotionEvent : window.DeviceOrientationEvent; }
  /** one of this sensor's lines in the reader's language */
  w(k, vars) { return t(`kit.w.imu.${this.constructor.kind}.${k}`, vars); }
  connectedCallback() {
    this.#offLang = onLang(() => this.#relabel());
    this.$("button").textContent = this.w("ask");
    this.ready();
    const A = this.#api;
    if (A && typeof A.requestPermission === "function") { this.$("button").hidden = false; this.note("askNote"); }
    else if (A) this.#listen();
    else this.note("missing");
  }
  disconnectedCallback() { this.#off?.(); this.#off = null; this.#offLang?.(); this.#offLang = null; }
  #relabel() { this.$("button").textContent = this.w("ask"); this.note(this.#say); this.words(); }
  async #ask() {   // motion access needs a tap and a yes
    try { if ((await this.#api.requestPermission()) === "granted") { this.$("button").hidden = true; this.#listen(); return; } } catch { /* refused */ }
    this.note("deniedNote");
  }
  #listen() {
    const type = this.constructor.event;
    const on = (e) => { if (this.take(e) && !this.live) { this.live = true; this.note("liveNote"); } };
    window.addEventListener(type, on);
    this.#off = () => window.removeEventListener(type, on);
    setTimeout(() => { if (!this.live) this.note("missing"); }, 1500);
  }
  /** the note under it, by its key (askNote, deniedNote, liveNote, missing); null for none */
  note(k) { this.#say = k ?? null; this.$(".note").textContent = k ? this.w(k) : ""; }
  tell() { this.dispatchEvent(new Event("input", { bubbles: true })); }
  body() { return ""; }
  ready() {}
  /** the readings' words again, in the language now in use */
  words() {}
  /** Use one sensor event; true if it carried a reading. */
  take() { return false; }
}

// ---------------------------------------------------------------- tilt
const LEVEL_MAX = 30;   // degrees of tilt at the rim
class TcLevel extends TcImu {
  static event = "deviceorientation";
  static kind = "level";
  #p = NaN; #r = NaN;
  body() {
    return `<div class="face" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="90">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle class="ring" cx="50" cy="50" r="48"/>
        <circle class="guide" cx="50" cy="50" r="${(48 * 5) / LEVEL_MAX}"/><circle class="guide" cx="50" cy="50" r="${(48 * 15) / LEVEL_MAX}"/>
        <line class="cross" x1="2" y1="50" x2="98" y2="50"/><line class="cross" x1="50" y1="2" x2="50" y2="98"/>
        <text class="lab" x="53" y="${50 - (48 * 15) / LEVEL_MAX - 5}">15°</text>
        <circle class="dot" cx="50" cy="50" r="7"/>
      </svg></div>`;
  }
  constructor() {
    super();
    const f = this.$(".face");
    f.addEventListener("pointerdown", (e) => { if (this.live) return; f.setPointerCapture(e.pointerId); this.#fromPointer(e); });
    f.addEventListener("pointermove", (e) => { if (!this.live && f.hasPointerCapture(e.pointerId)) this.#fromPointer(e); });
    f.addEventListener("keydown", (e) => {
      if (this.live) return;
      const by = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1], Home: null }[e.key];
      if (by === undefined) return;
      e.preventDefault();
      const k = e.shiftKey ? 10 : 1;
      if (by === null) this.#set(0, 0); else this.#set(this.#p + by[0] * k, this.#r + by[1] * k);
    });
  }
  /** Degrees the top edge is raised (negative: lowered). */
  get pitch() { return Math.round(this.#p); }
  /** Degrees the left edge is raised, so the phone leans right (negative: leans left). */
  get roll() { return Math.round(this.#r); }
  /** Degrees away from flat, both ways together. */
  get tilt() {
    const r = Math.PI / 180;
    return Math.round(Math.acos(clamp(Math.cos(this.#p * r) * Math.cos(this.#r * r), -1, 1)) / r);
  }
  ready() { this.#set(Number(this.getAttribute("pitch") ?? 0), Number(this.getAttribute("roll") ?? 0)); }
  take(e) {
    if (e.beta == null || e.gamma == null) return false;
    let p = e.beta, r = e.gamma;
    const turn = screen.orientation?.angle ?? 0;   // held sideways, the two swap
    if (turn === 90) [p, r] = [-r, p]; else if (turn === 270) [p, r] = [r, -p]; else if (turn === 180) [p, r] = [-p, -r];
    this.#set(p, r);
    return true;
  }
  #fromPointer(e) {
    const b = this.$(".face").getBoundingClientRect(), k = (2 * LEVEL_MAX) / b.width;
    // the bubble sits toward the raised side
    this.#set(-(e.clientY - b.top - b.height / 2) * k, -(e.clientX - b.left - b.width / 2) * k);
  }
  #set(p, r) {
    p = clamp(p, -180, 180); r = clamp(r, -90, 90);
    const same = Math.round(p) === this.pitch && Math.round(r) === this.roll;
    this.#p = p; this.#r = r;
    let x = -r / LEVEL_MAX, y = -p / LEVEL_MAX;
    const far = Math.hypot(x, y); if (far > 1) { x /= far; y /= far; }
    const dot = this.$(".dot");
    dot.setAttribute("cx", 50 + x * 41); dot.setAttribute("cy", 50 + y * 41);
    if (same) return;
    this.words();
    this.tell();
  }
  words() {
    if (Number.isNaN(this.#p)) return;
    const n = this.tilt, P = this.pitch, R = this.roll, f = this.$(".face");
    f.setAttribute("aria-label", this.w("label"));
    this.$(".dot").classList.toggle("ok", n < 1);
    this.$(".read").innerHTML = n < 1 ? this.w("level") : `${n}°<small>${this.w("off")}</small>`;
    // the two ways it leans, shown ("top up 5°") and said ("top up 5 degrees")
    const parts = (said) => [P ? this.w(`${P > 0 ? "topUp" : "topDown"}${said}`, { n: Math.abs(P) }) : "", R ? this.w(`${R > 0 ? "right" : "left"}${said}`, { n: Math.abs(R) }) : ""].filter(Boolean);
    this.$(".sub").textContent = parts("").join(" · ");
    f.setAttribute("aria-valuenow", n);
    f.setAttribute("aria-valuetext", n < 1 ? this.w("levelSaid") : this.w("offSaid", { n, says: parts("Said").join(", ") }));
  }
}

// ---------------------------------------------------------------- gyroscope
const GYRO_MAX = 360;   // degrees a second at the end of a bar
// the three ways of turning: kit.w.imu.gyro.<axis> and <axis>How ("Spin (flat, like a dial)")
const AXES = ["spin", "tip", "roll"];
// an iPhone or iPad in any browser (an iPad asking for the desktop site is a Mac with a touch screen): lib/viewport
const APPLE = typeof navigator !== "undefined" && (/iP(hone|od|ad)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
class TcGyro extends TcImu {
  static kind = "gyro";
  rate = { spin: 0, tip: 0, roll: 0, total: 0 };
  #last = 0; #peak = null;
  body() {
    return `<div class="axes" role="group">${AXES.map((k) =>
      `<div class="axis" data-k="${k}"><span><span class="nm"></span> <small></small></span><output>0°/s</output><div class="bar"><i></i></div></div>`).join("")}</div>`;
  }
  ready() { this.#draw(); }
  take(e) {
    const q = e.rotationRate;
    if (!q || q.alpha == null) return false;
    // about the phone's width (x), its length (y) and the screen's own axis (z): the spec's order is beta, gamma, alpha;
    // iOS and iPadOS (WebKit) give alpha, beta, gamma
    const a = q.alpha ?? 0, b = q.beta ?? 0, g = q.gamma ?? 0;
    const [x, y, z] = APPLE ? [a, b, g] : [b, g, a];
    const now = { spin: -z, tip: x, roll: y };
    const p = (this.#peak ??= { spin: 0, tip: 0, roll: 0 });
    for (const k in now) if (Math.abs(now[k]) >= Math.abs(p[k])) p[k] = now[k];
    // readings arrive ~60 a second; each shown one is the largest since the last, so a quick flick is never lost
    const t = performance.now(); if (t - this.#last < 120) return true;
    this.#last = t; this.#peak = null;
    this.rate = { ...p, total: Math.hypot(p.spin, p.tip, p.roll) };
    this.#draw();
    this.tell();
    return true;
  }
  #draw() {
    const r = this.rate;
    for (const k of AXES) {
      const row = this.$(`.axis[data-k="${k}"]`), v = Math.round(r[k]), w = (clamp(Math.abs(v) / GYRO_MAX, 0, 1) * 50);
      row.querySelector("output").textContent = `${signed(v)}°/s`;
      const bar = row.querySelector("i");
      bar.style.width = `${w}%`; bar.style.left = v < 0 ? `${50 - w}%` : "50%";
    }
    this.words();
  }
  words() {
    this.$(".axes").setAttribute("aria-label", this.w("label"));
    for (const k of AXES) { const row = this.$(`.axis[data-k="${k}"]`); row.querySelector(".nm").textContent = this.w(k); row.querySelector("small").textContent = `(${this.w(`${k}How`)})`; }
    const n = Math.round(this.rate.total);
    this.$(".read").innerHTML = `${n}<small>${this.w("perSecond")}</small>`;
    this.$(".sub").textContent = this.w(n < 2 ? "still" : n < 60 ? "slow" : n < 240 ? "turning" : "fast");
  }
}

// ---------------------------------------------------------------- accelerometer
const ACCEL_MAX = 1;   // g at the rim
class TcAccel extends TcImu {
  static kind = "accel";
  force = { x: 0, y: 0, z: 0, push: 0, peak: 0, total: 1 };
  #last = 0; #top = null; #peak = 0; #trail = []; #pure = true;
  body() {
    return `<div class="face" role="img">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle class="ring" cx="50" cy="50" r="48"/>
        <circle class="guide" cx="50" cy="50" r="24"/>
        <line class="cross" x1="2" y1="50" x2="98" y2="50"/><line class="cross" x1="50" y1="2" x2="50" y2="98"/>
        <text class="lab" x="53" y="21">½ g</text><text class="lab" x="53" y="8">1 g</text>
        <polyline class="trail" points=""/>
        <circle class="dot" cx="50" cy="50" r="6"/>
      </svg></div>`;
  }
  ready() { this.#draw(); }
  take(e) {
    const all = e.accelerationIncludingGravity, a = e.acceleration;
    const pure = a && a.x != null;   // some phones give only the reading with gravity in it
    const v = pure ? a : all;
    if (!v || v.x == null) return false;
    const now = { x: v.x / G, y: v.y / G, z: (v.z ?? 0) / G, pure };
    now.push = pure ? Math.hypot(now.x, now.y, now.z) : Math.abs(Math.hypot(now.x, now.y, now.z) - 1);
    now.total = all && all.x != null ? Math.hypot(all.x, all.y, all.z) / G : null;
    if (!this.#top || now.push >= this.#top.push) this.#top = now;
    // each shown reading is the hardest push since the last, so a jolt is never lost
    const t = performance.now(); if (t - this.#last < 120) return true;
    this.#last = t;
    const top = this.#top; this.#top = null;
    this.#peak = Math.max(this.#peak, top.push);
    this.force = { x: top.x, y: top.y, z: top.z, push: top.push, peak: this.#peak, total: top.total };
    this.#trail.push([top.x, top.y]); if (this.#trail.length > 20) this.#trail.shift();
    this.#draw(top.pure);
    this.tell();
    return true;
  }
  #draw(pure = true) {
    this.#pure = pure;
    const f = this.force, at = (x, y) => {
      let px = x / ACCEL_MAX, py = -y / ACCEL_MAX;   // the phone's y points to its top edge, the screen's down
      const far = Math.hypot(px, py); if (far > 1) { px /= far; py /= far; }
      return [50 + px * 42, 50 + py * 42];
    };
    const [cx, cy] = at(f.x, f.y), dot = this.$(".dot");
    dot.setAttribute("cx", cx); dot.setAttribute("cy", cy);
    this.$(".trail").setAttribute("points", this.#trail.map(([x, y]) => at(x, y).map((n) => n.toFixed(1)).join(",")).join(" "));
    this.$(".read").innerHTML = `${f.push.toFixed(2)}<small>g</small>`;
    this.words();
  }
  words() {
    const f = this.force, feel = this.w(f.push < 0.03 ? "rest" : f.push < 0.2 ? "gentle" : f.push < 0.6 ? "firm" : "hard");
    this.$(".sub").textContent = `${feel} · ${this.w("peak", { g: f.peak.toFixed(2) })}${this.#pure ? "" : ` · ${this.w("gravity")}`}`;
    this.$(".face").setAttribute("aria-label", this.w("said", { g: f.push.toFixed(2), feel }));
  }
}

for (const [name, cls] of [["tc-level", TcLevel], ["tc-gyro", TcGyro], ["tc-accel", TcAccel]]) {
  if (!customElements.get(name)) customElements.define(name, cls);
}
