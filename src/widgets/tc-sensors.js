// The sensor tiles: one web component per sensor a web page can reach, on one shared tile. Plain
// JavaScript, like the rest of src/widgets/. Each tile says what it reads, shows the reading large,
// and is in one of five states, always in words: ready (a Start button: nothing is asked for until
// the reader taps it), live, off (switched off in the account's device settings: the page sets
// the `off` attribute to say why), not allowed, or not on this device.
// A live tile fires `reading` with its latest values in `detail`, and its `.reading` holds them.
// Units are US customary: mph, feet. Nothing is recorded or sent anywhere.
//   <tc-gps></tc-gps> <tc-motion></tc-motion> <tc-sound></tc-sound> <tc-camera-light></tc-camera-light>
//   <tc-battery></tc-battery> <tc-network></tc-network> <tc-clock></tc-clock> <tc-wake></tc-wake>
import { t, onLang, lang } from "../lib/copy.ts";

const css = `
:host { display: block; font-family: var(--sans, system-ui); color: var(--ink, #111); }
.tile { background: var(--sheet, #fff); border-radius: 6px; padding: 14px 16px; display: grid; gap: 6px; min-height: 170px; height: 100%; box-sizing: border-box;
        border-top: 4px solid var(--line, #ccd); align-content: start; }
:host([state="live"]) .tile { border-top-color: var(--c3, #138a72); }
header { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
h3 { margin: 0; font: 600 19px/1.2 var(--disp, var(--sans, system-ui)); }
.state { font: 700 13px/1 var(--sans, system-ui); letter-spacing: .05em; text-transform: uppercase; color: var(--mute, #667); white-space: nowrap; }
:host([state="live"]) .state { color: var(--ink, #111); }
:host([state="live"]) .state::before { content: "● "; color: var(--c3, #138a72); }
.big { font: 700 32px/1.1 var(--disp, var(--sans, system-ui)); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.big small { font: 600 18px var(--sans, system-ui); color: var(--mute, #667); margin-left: 4px; }
.small { font: 16px/1.4 var(--sans, system-ui); color: var(--ink2, #333); font-variant-numeric: tabular-nums; }
.note { margin: 0; font: 14px/1.4 var(--sans, system-ui); color: var(--mute, #667); }
.extra:empty, .big:empty, .small:empty, .note:empty { display: none; }
canvas, video { display: block; width: 100%; border-radius: 4px; }
canvas { height: 48px; }
video { max-height: 120px; object-fit: cover; background: #000; }
.bar { height: 14px; border-radius: 7px; background: var(--line, #ccd); overflow: hidden; }
.bar i { display: block; height: 100%; background: var(--series1, #2f55a4); width: 0; }
button { justify-self: start; min-height: 44px; padding: 8px 16px; font: 600 16px var(--sans, system-ui); border-radius: 4px; cursor: pointer;
         background: none; color: var(--ink, #111); border: 1.5px solid var(--ink, #111); }
@media (hover: hover) { button:hover { background: var(--tint, #e3e8f2); } }
button:focus-visible { outline: 3px solid var(--c3, #138a72); outline-offset: 2px; }
button[hidden] { display: none; }
`;

// the words are kit.w.sensors.*: state.<state> for the five states, <id>.title and <id>.<note> for each sensor
const POINTS = ["n", "nne", "ne", "ene", "e", "ese", "se", "sse", "s", "ssw", "sw", "wsw", "w", "wnw", "nw", "nnw"];
export const cardinal = (deg) => t(`kit.w.abbr.${POINTS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16]}`);
const loc = () => (lang() === "en" ? "en-US" : lang());
const w = (k, vars) => t(`kit.w.sensors.${k}`, vars);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** The shared tile. A sensor subclass sets `id` (its words are kit.w.sensors.<id>.*) and implements supported(),
 *  start() and stop(); refresh() shows the last reading again in the reader's language, where it would not come by
 *  itself soon. A note is text or a function giving it (said again when the language changes). */
export class TcSensor extends HTMLElement {
  static id = "sensor";
  static get title() { return w(`${this.id}.title`); }
  /** true: starts by itself (nothing to ask permission for) */
  static auto = false;
  static get startLabel() { return w("start"); }
  static get stopLabel() { return w("stop"); }
  reading = null;
  #note = null; #offLang = null;
  constructor() {
    super();
    this.attachShadow({ mode: "open" }).innerHTML = `<style>${css}</style><section class="tile" part="tile">
      <header><h3></h3><span class="state"></span></header>
      <div class="big"></div><div class="small"></div><div class="extra"></div><p class="note"></p>
      <button type="button" class="go"></button></section>`;
    this.$ = (s) => this.shadowRoot.querySelector(s);
    this.$(".go").addEventListener("click", () => (this.getAttribute("state") === "live" ? this.#halt() : this.#begin()));
  }
  static get observedAttributes() { return ["off"]; }
  attributeChangedCallback() { if (this.isConnected) this.#init(); }
  connectedCallback() {
    this.#title();
    this.#offLang = onLang(() => this.#relabel());
    this.#init();
  }
  disconnectedCallback() { if (this.getAttribute("state") === "live") this.#halt(); this.#offLang?.(); this.#offLang = null; }
  #title() {
    this.$(".tile").setAttribute("aria-label", this.constructor.title);
    this.$("h3").textContent = this.constructor.title;
  }
  #relabel() {
    this.#title();
    const state = this.getAttribute("state");
    if (!state) return;
    this.$(".state").textContent = w(`state.${state}`);
    this.$(".note").textContent = (typeof this.#note === "function" ? this.#note() : this.#note) ?? "";
    this.$(".go").textContent = state === "live" ? this.constructor.stopLabel : this.constructor.startLabel;
    if (state === "live") this.refresh();
  }

  #init() {
    const off = this.getAttribute("off");
    if (off !== null) { if (this.getAttribute("state") === "live") this.#halt(); return this.setState("off", off || (() => w("offNote"))); }
    if (!this.supported()) return this.setState("none", () => this.noneNote ?? w("noneNote"));
    if (this.constructor.auto) return void this.#begin();
    if (this.getAttribute("state") !== "live") this.setState("ready", () => this.readyNote ?? "");
  }
  async #begin() {
    this.setState("waiting", "");
    try { await this.start(); if (this.getAttribute("state") === "waiting") this.setState("live", () => this.liveNote ?? ""); }
    catch (e) {
      const denied = e && (e.name === "NotAllowedError" || e.code === 1 || /denied|permission/i.test(String(e.message)));
      this.stop();
      // an error the kit raises names its words (e.key); a browser's comes as it is
      this.setState(denied ? "denied" : "none", denied ? () => w("deniedNote") : e?.key ? () => w(e.key) : String(e?.message ?? e));
    }
  }
  #halt() { this.stop(); this.setState("ready", () => this.readyNote ?? ""); }

  setState(state, note) {
    this.setAttribute("state", state);
    this.#note = note;
    this.$(".state").textContent = w(`state.${state}`);
    this.$(".note").textContent = (typeof note === "function" ? note() : note) ?? "";
    const b = this.$(".go"), auto = this.constructor.auto;
    b.hidden = !(state === "ready" || (state === "live" && !auto));
    b.textContent = state === "live" ? this.constructor.stopLabel : this.constructor.startLabel;
    if (state !== "live") { this.$(".big").textContent = ""; this.$(".small").textContent = ""; }
  }
  /** Show a reading: big (HTML, escaped by the caller), small (text), and tell the page. */
  publish(reading, big, small) {
    this.reading = reading;
    if (this.getAttribute("state") !== "live") this.setState("live", () => this.liveNote ?? "");
    this.$(".big").innerHTML = big;
    this.$(".small").textContent = small ?? "";
    this.dispatchEvent(new CustomEvent("reading", { detail: reading, bubbles: true }));
  }
  supported() { return true; }
  async start() {}
  stop() {}
  refresh() {}
}

/** A rolling line of the last n values, drawn in the chart blue. */
class Spark {
  constructor(canvas, n = 120) { this.c = canvas; this.v = []; this.n = n; }
  push(x, max) {
    this.v.push(x); if (this.v.length > this.n) this.v.shift();
    const c = this.c, dpr = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
    if (!w) return;
    if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr; }
    const g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    g.strokeStyle = getComputedStyle(this.c).getPropertyValue("--series1").trim() || "#2f55a4"; g.lineWidth = 2; g.beginPath();
    this.v.forEach((y, i) => { const px = (i / (this.n - 1)) * w, py = h - 2 - Math.min(1, y / max) * (h - 4); i ? g.lineTo(px, py) : g.moveTo(px, py); });
    g.stroke();
  }
}

// ---------------------------------------------------------------- position
class TcGps extends TcSensor {
  static id = "gps";
  get readyNote() { return w("gps.ready"); }
  supported() { return "geolocation" in navigator; }
  #show(r) {
    const ns = `${Math.abs(r.lat).toFixed(4)}° ${t(r.lat >= 0 ? "kit.w.abbr.n" : "kit.w.abbr.s")}`, ew = `${Math.abs(r.lon).toFixed(4)}° ${t(r.lon >= 0 ? "kit.w.abbr.e" : "kit.w.abbr.w")}`;
    const mph = Math.round(r.mph ?? 0);
    const move = r.mph == null ? w("gps.unknown") : r.mph < 1 ? w("gps.still") : r.heading == null || Number.isNaN(r.heading) ? w("gps.moving", { mph }) : w("gps.toward", { mph, dir: cardinal(r.heading) });
    this.publish(r, `${ns}<br>${ew}`, [w("gps.within", { ft: r.accFt.toLocaleString(loc()) }), move, r.altFt == null ? "" : w("gps.up", { ft: r.altFt.toLocaleString(loc()) })].filter(Boolean).join(" · "));
  }
  refresh() { if (this.reading) this.#show(this.reading); }
  start() {
    return new Promise((ok, fail) => {
      let first = true;
      this.watch = navigator.geolocation.watchPosition((p) => {
        const c = p.coords, ft = (m) => Math.round(m * 3.28084);
        this.#show({ lat: c.latitude, lon: c.longitude, accFt: ft(c.accuracy), altFt: c.altitude == null ? null : ft(c.altitude),
                     mph: c.speed == null ? null : c.speed * 2.23694, heading: c.heading, at: p.timestamp });
        if (first) { first = false; ok(); }
      }, (e) => { if (first) { first = false; fail(e); } else this.setState("live", () => w("gps.lost", { why: e.message })); },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 30000 });
    });
  }
  stop() { if (this.watch != null) navigator.geolocation.clearWatch(this.watch); this.watch = null; }
}

// ---------------------------------------------------------------- motion
class TcMotion extends TcSensor {
  static id = "motion";
  get readyNote() { return w("motion.ready"); }
  get noneNote() { return w("motion.none"); }
  supported() { return "DeviceMotionEvent" in window; }
  async start() {
    const D = window.DeviceMotionEvent;
    if (typeof D.requestPermission === "function" && (await D.requestPermission()) !== "granted") throw Object.assign(new Error("denied"), { name: "NotAllowedError" });
    this.$(".extra").innerHTML = "<canvas aria-hidden='true'></canvas>";
    this.spark = new Spark(this.$("canvas"));
    let got = false, last = 0, peak = 0;
    this.on = (e) => {
      const a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
      got = true;
      let g = Math.abs(Math.hypot(a.x, a.y, a.z) / 9.80665 - 1);   // how far from resting still
      const rot = e.rotationRate ? Math.hypot(e.rotationRate.alpha ?? 0, e.rotationRate.beta ?? 0, e.rotationRate.gamma ?? 0) : null;
      this.spark.push(g, 1);
      // readings arrive ~60 a second; each shown one is the peak since the last, so a jolt is never lost
      peak = Math.max(peak, g);
      const now = performance.now(); if (now - last < 150) return; last = now;
      g = peak; peak = 0;
      this.publish({ g, rot }, `${g.toFixed(2)}<small>g</small>`, w(g < 0.05 ? "motion.still" : g < 0.3 ? "motion.moving" : g < 1 ? "motion.shaking" : "motion.jolt") + (rot == null ? "" : ` · ${w("motion.turning", { n: Math.round(rot) })}`));
    };
    addEventListener("devicemotion", this.on);
    setTimeout(() => { if (!got && this.on) { this.stop(); this.setState("none", () => w("motion.noReadings")); } }, 2500);
  }
  stop() { if (this.on) removeEventListener("devicemotion", this.on); this.on = null; this.$(".extra").innerHTML = ""; }
}

// ---------------------------------------------------------------- sound
class TcSound extends TcSensor {
  static id = "sound";
  get readyNote() { return w("sound.ready"); }
  get liveNote() { return w("sound.live"); }
  supported() { return !!navigator.mediaDevices?.getUserMedia && "AudioContext" in window; }
  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    this.ctx = new AudioContext();
    await this.ctx.resume().catch(() => {});   // a browser may start it paused until a tap
    // held on the element: Chrome garbage-collects a source node nothing references, and the meter falls silent while
    // everything still reports running (found)
    const src = (this.src = this.ctx.createMediaStreamSource(this.stream)), an = (this.an = this.ctx.createAnalyser());
    an.fftSize = 2048; src.connect(an);
    const buf = new Float32Array(an.fftSize), hist = [];
    this.$(".extra").innerHTML = "<div class='bar'><i></i></div>";
    const tick = () => {
      an.getFloatTimeDomainData(buf);
      let s = 0; for (const x of buf) s += x * x;
      const db = Math.max(-90, 20 * Math.log10(Math.sqrt(s / buf.length) || 1e-9));
      hist.push(db); if (hist.length > 100) hist.shift();
      const quiet = [...hist].sort((a, b) => a - b)[Math.floor(hist.length * 0.1)];
      const above = Math.max(0, db - quiet);
      this.$(".bar i").style.width = `${Math.round(((db + 90) / 90) * 100)}%`;
      this.publish({ db, above }, `${Math.round(db)}<small>dB</small>`, hist.length < 20 ? w("sound.learning") : w("sound.above", { n: Math.round(above) }));
      this.t = setTimeout(tick, 100);
    };
    tick();
  }
  stop() { clearTimeout(this.t); this.stream?.getTracks().forEach((t) => t.stop()); void this.ctx?.close().catch(() => {}); this.stream = this.ctx = this.src = this.an = null; this.$(".extra").innerHTML = ""; }
}

// ---------------------------------------------------------------- light, through the camera
class TcCameraLight extends TcSensor {
  static id = "light";
  get readyNote() { return w("light.ready"); }
  get liveNote() { return w("light.live"); }
  refresh() { this.$("video")?.setAttribute("aria-label", w("light.view")); }
  supported() { return !!navigator.mediaDevices?.getUserMedia; }
  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: 320, height: 240 } });
    this.$(".extra").innerHTML = "<video muted playsinline></video>";
    this.$("video").setAttribute("aria-label", w("light.view"));
    const v = this.$("video"); v.srcObject = this.stream; await v.play().catch(() => {});
    const c = document.createElement("canvas"); c.width = 32; c.height = 24;
    const g = c.getContext("2d", { willReadFrequently: true });
    const tick = () => {
      if (v.readyState >= 2) {
        g.drawImage(v, 0, 0, 32, 24);
        const d = g.getImageData(0, 0, 32, 24).data; let s = 0;
        for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
        const pct = (s / (d.length / 4) / 255) * 100;
        this.publish({ pct }, `${Math.round(pct)}<small>%</small>`, w(pct < 8 ? "light.dark" : pct < 25 ? "light.dim" : pct < 60 ? "light.day" : "light.bright"));
      }
      this.t = setTimeout(tick, 500);
    };
    tick();
  }
  stop() { clearTimeout(this.t); this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.$(".extra").innerHTML = ""; }
}

// ---------------------------------------------------------------- battery
class TcBattery extends TcSensor {
  static id = "battery";
  static auto = true;
  get noneNote() { return w("battery.none"); }
  refresh() { this.on?.(); }
  supported() { return "getBattery" in navigator; }
  async start() {
    this.b = await navigator.getBattery();
    this.on = () => {
      const b = this.b, pct = Math.round(b.level * 100);
      const hm = (s) => (Number.isFinite(s) && s > 0 ? w("battery.hm", { h: Math.floor(s / 3600), m: Math.round((s % 3600) / 60) }) : "");
      const says = b.charging ? (hm(b.chargingTime) ? w("battery.full", { t: hm(b.chargingTime) }) : w("battery.charging")) : hm(b.dischargingTime) ? w("battery.left", { t: hm(b.dischargingTime) }) : w("battery.on");
      this.publish({ pct, charging: b.charging }, `${pct}<small>%</small>`, says);
    };
    for (const e of ["levelchange", "chargingchange", "chargingtimechange", "dischargingtimechange"]) this.b.addEventListener(e, this.on);
    this.on();
  }
  stop() { if (this.b && this.on) for (const e of ["levelchange", "chargingchange", "chargingtimechange", "dischargingtimechange"]) this.b.removeEventListener(e, this.on); }
}

// ---------------------------------------------------------------- network
class TcNetwork extends TcSensor {
  static id = "network";
  static auto = true;
  refresh() { this.on?.(); }
  async start() {
    const c = navigator.connection;
    this.on = () => {
      const online = navigator.onLine;
      const bits = c ? [c.effectiveType && c.effectiveType.toUpperCase(), c.downlink ? w("network.mbps", { n: c.downlink }) : "", c.rtt ? w("network.rtt", { n: c.rtt }) : "", c.saveData ? w("network.saver") : ""].filter(Boolean).join(" · ") : "";
      this.publish({ online, type: c?.effectiveType ?? null, mbps: c?.downlink ?? null }, w(online ? "network.online" : "network.offline"), online ? bits || w("network.noSpeed") : w("network.cached"));
    };
    addEventListener("online", this.on); addEventListener("offline", this.on); c?.addEventListener?.("change", this.on);
    this.on();
  }
  stop() { removeEventListener("online", this.on); removeEventListener("offline", this.on); navigator.connection?.removeEventListener?.("change", this.on); }
}

// ---------------------------------------------------------------- clock
class TcClock extends TcSensor {
  static id = "clock";
  static auto = true;
  async start() {
    const tick = () => {
      const d = new Date();
      const local = d.toLocaleTimeString(loc(), { hour: "numeric", minute: "2-digit", second: "2-digit" });
      const utc = d.toISOString().slice(11, 19);
      this.publish({ at: d.toISOString() }, esc(local), `${utc} UTC · ${d.toLocaleDateString(loc(), { weekday: "long", month: "long", day: "numeric" })}`);
      this.t = setTimeout(tick, 1000 - (Date.now() % 1000));
    };
    tick();
  }
  stop() { clearTimeout(this.t); }
}

// ---------------------------------------------------------------- keep the screen on
class TcWake extends TcSensor {
  static id = "wake";
  static get startLabel() { return w("wake.start"); }
  static get stopLabel() { return w("wake.stop"); }
  get readyNote() { return w("wake.ready"); }
  get liveNote() { return w("wake.live"); }
  get noneNote() { return w("wake.none"); }
  refresh() { if (this.lock) this.publish({ on: true }, w("wake.on"), ""); }
  supported() { return "wakeLock" in navigator; }
  async start() {
    const take = async () => { this.lock = await navigator.wakeLock.request("screen"); this.publish({ on: true }, w("wake.on"), ""); };
    await take();
    this.vis = () => { if (document.visibilityState === "visible" && this.getAttribute("state") === "live") void take().catch(() => {}); };
    document.addEventListener("visibilitychange", this.vis);
  }
  stop() { void this.lock?.release().catch(() => {}); this.lock = null; if (this.vis) document.removeEventListener("visibilitychange", this.vis); }
}

// ---------------------------------------------------------------- the flashlight
class TcTorch extends TcSensor {
  static id = "torch";
  static get startLabel() { return w("torch.start"); }
  static get stopLabel() { return w("torch.stop"); }
  get readyNote() { return w("torch.ready"); }
  get liveNote() { return w("torch.live"); }
  get noneNote() { return w("torch.none"); }
  refresh() { if (this.stream) this.publish({ on: true }, w("torch.on"), ""); }
  supported() { return !!navigator.mediaDevices?.getUserMedia; }
  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    const track = this.stream.getVideoTracks()[0];
    if (!track?.getCapabilities?.().torch) {
      const key = /iPhone|iPad/.test(navigator.userAgent) ? "torch.iphone" : "torch.cannot";
      throw Object.assign(new Error(w(key)), { key });
    }
    await track.applyConstraints({ advanced: [{ torch: true }] });
    this.publish({ on: true }, w("torch.on"), "");
  }
  stop() { this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; }
}

// ---------------------------------------------------------------- NFC tags
class TcNfc extends TcSensor {
  static id = "nfc";
  static get startLabel() { return w("nfc.start"); }
  get readyNote() { return w("nfc.ready"); }
  get liveNote() { return w("nfc.live"); }
  get noneNote() { return w("nfc.none"); }
  supported() { return "NDEFReader" in window; }
  async start() {
    this.ctl = new AbortController();
    const reader = new window.NDEFReader();
    await reader.scan({ signal: this.ctl.signal });
    reader.onreading = (e) => {
      const said = [...e.message.records].map((r) => {
        if (r.recordType === "text") return new TextDecoder(r.encoding || "utf-8").decode(r.data);
        if (r.recordType === "url" || r.recordType === "absolute-url") return new TextDecoder().decode(r.data);
        return r.mediaType ? w("nfc.media", { type: r.mediaType, n: r.data?.byteLength ?? 0 }) : r.recordType;
      });
      navigator.vibrate?.(30);
      this.publish({ serial: e.serialNumber, records: said }, esc(said[0] ?? w("nfc.empty")), `${w("nfc.records", { n: said.length })}${e.serialNumber ? ` · ${w("nfc.serial", { serial: e.serialNumber })}` : ""}`);
    };
    reader.onreadingerror = () => this.publish({ serial: null, records: [] }, w("nfc.unreadable"), w("nfc.noNdef"));
  }
  stop() { this.ctl?.abort(); this.ctl = null; }
}

for (const [name, cls] of [["tc-torch", TcTorch], ["tc-nfc", TcNfc], ["tc-gps", TcGps], ["tc-motion", TcMotion], ["tc-sound", TcSound], ["tc-camera-light", TcCameraLight],
  ["tc-battery", TcBattery], ["tc-network", TcNetwork], ["tc-clock", TcClock], ["tc-wake", TcWake]]) {
  if (!customElements.get(name)) customElements.define(name, cls);
}
