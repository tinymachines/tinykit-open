// <tc-scan>: read a QR code with the camera, or from a photo. Where the phone has its own reader (BarcodeDetector:
// Chrome on Android) it is used; everywhere else, iPhone first, the kit's own (lib/qrscan.ts, written from the
// standard). Nothing is sent anywhere: the picture is read on the phone and dropped. When a code is read the camera
// stops, the phone buzzes, the code is outlined, and `scan` fires with { text, via, version, level }; the page decides
// what to offer (open a link, copy, join a network). `.start()` opens the camera again.
//   attributes: off (why the camera may not be used: said, and the photo button stays), reader="kit" (always the
//   kit's own reader, even where the phone has one)
//   data-reader on the element says which reader is in use ("phone" or "kit"); data-state is idle, live, read or failed
import { readQr } from "../lib/qrscan.ts";
import { t, onLang } from "../lib/copy.ts";

const css = `
:host { display: block; font-family: var(--sans, system-ui); color: var(--ink, #111); }
.view { position: relative; background: #000; border-radius: 6px; overflow: hidden; aspect-ratio: 4 / 3; display: none; }
:host([data-state="live"]) .view, :host([data-state="read"]) .view { display: block; }
video, .still { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.still { display: none; }
:host([data-state="read"]) .still { display: block; }
:host([data-state="read"]) video { visibility: hidden; }
:host([data-state="read"][data-from="photo"]) .view { display: none; }
svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.aim { fill: none; stroke: var(--sheet, #fff); stroke-width: 3; stroke-dasharray: 14 10; opacity: 0.85; }
:host([data-state="read"]) .aim { display: none; }
.got { fill: none; stroke: var(--c2, #b8741a); stroke-width: 6; stroke-linejoin: round; }
.got-under { fill: none; stroke: var(--ink, #111); stroke-width: 10; stroke-linejoin: round; opacity: 0.6; }
.controls { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
button, label.btn { min-height: 44px; padding: 8px 16px; font: 600 16px var(--sans, system-ui); border-radius: 4px; cursor: pointer;
         background: var(--ink, #111); color: var(--sheet, #fff); border: 1.5px solid var(--ink, #111); display: inline-flex; align-items: center; box-sizing: border-box; }
button.quiet, label.btn { background: var(--sheet, #fff); color: var(--ink, #111); }
button:focus-visible, label.btn:focus-within { outline: 3px solid var(--c3, #138a72); outline-offset: 2px; }
button[hidden] { display: none; }
button.quiet[aria-pressed="true"] { background: var(--tint, #e3e8f2); box-shadow: inset 0 0 0 1.5px var(--ink, #111); }   /* The light, on */
button:active:not(:disabled) { transform: translateY(1px); }
input[type=file] { position: absolute; width: 1px; height: 1px; opacity: 0; }
.note { font: 16px/1.45 var(--sans, system-ui); color: var(--mute, #667); margin: 8px 0 0; }
.note:empty { display: none; }
`;

const CAMERA_LONG = 960;   // a frame is read at most this many pixels across: enough for a code across a room
const PHOTO_LONG = 1600;

class TcScan extends HTMLElement {
  #stream = null; #timer = 0; #detector = null; #busy = false; #canvas = document.createElement("canvas"); #off = null; #say = null; #offLang = null;
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${css}</style>
      <div class="view" part="view"><video playsinline muted aria-hidden="true"></video><canvas class="still" aria-hidden="true"></canvas>
        <svg aria-hidden="true"><rect class="aim" x="25%" y="12%" width="50%" height="76%" rx="10"/><g class="mark"></g></svg></div>
      <div class="controls">
        <button type="button" class="go"></button>
        <button type="button" class="quiet stop" hidden></button>
        <button type="button" class="quiet light" hidden aria-pressed="false"></button>
        <label class="btn photo"><span></span><input type="file" accept="image/*"></label>
      </div>
      <p class="note" role="status" aria-live="polite"></p>`;
    this.$ = (s) => root.querySelector(s);
    this.$(".go").addEventListener("click", () => void this.start());
    this.$(".stop").addEventListener("click", () => { this.stop(); this.#state("idle"); this.#note(null); });
    this.$(".light").addEventListener("click", () => void this.#light());
    this.$("input").addEventListener("change", (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void this.readFile(f); });
  }

  /** every word on it, in the reader's language (again when the language changes) */
  #words() {
    this.$(".go").textContent = t("kit.w.scan.go");
    this.$(".stop").textContent = t("kit.w.scan.stop");
    this.$(".light").textContent = t("kit.w.scan.light");
    this.$(".photo span").textContent = t("kit.w.scan.photo");
    if (this.#say) this.#note(...this.#say);
  }

  async connectedCallback() {
    this.#words();
    this.#offLang = onLang(() => this.#words());
    this.#state("idle");
    this.dataset.reader = "kit";
    if (this.getAttribute("reader") !== "kit" && "BarcodeDetector" in window) {
      try {
        const formats = await window.BarcodeDetector.getSupportedFormats();
        if (formats.includes("qr_code")) { this.#detector = new window.BarcodeDetector({ formats: ["qr_code"] }); this.dataset.reader = "phone"; }
      } catch { /* the kit's reader, then */ }
    }
    const off = this.getAttribute("off");
    if (off) { this.$(".go").hidden = true; this.#note(null); this.$(".note").textContent = off; }
    else if (!navigator.mediaDevices?.getUserMedia) { this.$(".go").hidden = true; this.#note("noCamera"); }
    const hide = () => { if (document.hidden && this.#stream) { this.stop(); this.#state("idle"); this.#note("hidden"); } };
    document.addEventListener("visibilitychange", hide);
    this.#off = () => document.removeEventListener("visibilitychange", hide);
  }
  disconnectedCallback() { this.stop(); this.#off?.(); this.#offLang?.(); this.#offLang = null; }

  async start() {
    if (this.getAttribute("off")) return;
    this.stop();
    this.$(".mark").innerHTML = "";
    this.#note("asking");
    try {
      this.#stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
    } catch (e) {
      this.#state("failed");
      if (e?.name === "NotAllowedError") this.#note("refused");
      else if (e?.name === "NotFoundError") this.#note("none");
      else this.#note("failed", { why: e?.message ?? e });
      return;
    }
    const video = this.$("video");
    video.srcObject = this.#stream;
    await video.play().catch(() => {});
    const track = this.#stream.getVideoTracks()[0];
    this.$(".light").hidden = !track?.getCapabilities?.().torch;
    this.$(".go").hidden = true; this.$(".stop").hidden = false;
    this.#state("live");
    this.#note("point");
    this.#tick();
  }

  stop() {
    clearTimeout(this.#timer); this.#timer = 0;
    this.#stream?.getTracks().forEach((t) => t.stop()); this.#stream = null;
    const video = this.$("video"); if (video) video.srcObject = null;
    this.$(".light").hidden = true; this.$(".light").setAttribute("aria-pressed", "false");
    this.$(".stop").hidden = true;
    if (!this.getAttribute("off") && navigator.mediaDevices?.getUserMedia) this.$(".go").hidden = false;
  }

  /** Read the code in a picture the reader picked (a photo, a screenshot). */
  async readFile(file) {
    this.stop();
    this.#note("reading");
    let bmp;
    try { bmp = await createImageBitmap(file); } catch { this.#state("failed"); this.#note("notPicture"); return; }
    const k = Math.min(1, PHOTO_LONG / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
    let got = null;
    if (this.#detector) { try { got = this.#fromDetector(await this.#detector.detect(bmp), k); } catch { got = null; } }
    if (!got) { const img = this.#pixels(bmp, w, h); got = img && this.#fromKit(readQr(img)); }
    bmp.close?.();
    if (got) this.#found(got, null);
    else { this.#state("failed"); this.#note("noCode"); }
  }

  #tick() {
    if (!this.#stream) return;
    const video = this.$("video");
    const next = () => { if (this.#stream) this.#timer = setTimeout(() => this.#tick(), this.#detector ? 120 : 160); };
    if (this.#busy || video.readyState < 2 || !video.videoWidth) { next(); return; }
    this.#busy = true;
    const done = (got) => { this.#busy = false; if (got && this.#stream) this.#found(got, video); else next(); };
    if (this.#detector) {
      this.#detector.detect(video).then((codes) => done(this.#fromDetector(codes, 1)), () => done(null));
      return;
    }
    const k = Math.min(1, CAMERA_LONG / Math.max(video.videoWidth, video.videoHeight));
    const w = Math.round(video.videoWidth * k), h = Math.round(video.videoHeight * k);
    const img = this.#pixels(video, w, h);
    // corners come back in the frame's pixels; the outline wants the video's
    const got = img && this.#fromKit(readQr(img));
    if (got) got.corners = got.corners.map((p) => ({ x: p.x / k, y: p.y / k }));
    done(got);
  }

  #pixels(src, w, h) {
    const c = this.#canvas; c.width = w; c.height = h;
    const g = c.getContext("2d", { willReadFrequently: true });
    if (!g) return null;
    g.drawImage(src, 0, 0, w, h);
    return g.getImageData(0, 0, w, h);
  }
  #fromDetector(codes, k) {
    const c = codes?.find((x) => x.format === "qr_code") ?? codes?.[0];
    return c ? { text: c.rawValue, via: "phone", version: null, level: null, corners: (c.cornerPoints ?? []).map((p) => ({ x: p.x / k, y: p.y / k })) } : null;
  }
  #fromKit(r) { return r ? { text: r.text, via: "kit", version: r.version, level: r.level, corners: r.corners } : null; }

  #found(got, video) {
    this.dataset.from = video ? "camera" : "photo";
    if (video) {   // keep the frame it was read from, outlined, once the camera is off
      const still = this.$(".still");
      still.width = video.videoWidth; still.height = video.videoHeight;
      still.getContext("2d")?.drawImage(video, 0, 0);
      if (got.corners.length === 4) this.#outline(got.corners, video.videoWidth, video.videoHeight);
    }
    this.stop();
    this.#state("read");
    navigator.vibrate?.(30);
    if (got.via === "kit" && got.version) this.#note("readKit", { version: got.version, level: got.level });
    else this.#note("read");
    this.dispatchEvent(new CustomEvent("scan", { detail: { text: got.text, via: got.via, version: got.version, level: got.level } }));
  }

  /** The code's outline on the picture, which the video covers (object-fit: cover): mapped the same way. */
  #outline(pts, vw, vh) {
    const box = this.$(".view").getBoundingClientRect();
    const s = Math.max(box.width / vw, box.height / vh), ox = (box.width - vw * s) / 2, oy = (box.height - vh * s) / 2;
    const d = pts.map((p, i) => `${i ? "L" : "M"}${(ox + p.x * s).toFixed(1)} ${(oy + p.y * s).toFixed(1)}`).join(" ") + " Z";
    this.$("svg").setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
    this.$(".mark").innerHTML = `<path class="got-under" d="${d}"/><path class="got" d="${d}"/>`;
  }

  async #light() {
    const track = this.#stream?.getVideoTracks()[0], b = this.$(".light");
    if (!track) return;
    const on = b.getAttribute("aria-pressed") !== "true";
    try { await track.applyConstraints({ advanced: [{ torch: on }] }); b.setAttribute("aria-pressed", String(on)); }
    catch { b.hidden = true; }
  }

  #state(s) { this.dataset.state = s; }
  /** the line under it, by its key (kit.w.scan.<k>); null for none */
  #note(k, vars) { this.#say = k ? [k, vars] : null; this.$(".note").textContent = k ? t(`kit.w.scan.${k}`, vars) : ""; }
}

if (!customElements.get("tc-scan")) customElements.define("tc-scan", TcScan);
