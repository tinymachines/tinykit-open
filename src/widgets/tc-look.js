// <tc-look>: look through the phone at things that are not drawn on the world. The camera's picture, with the
// horizon, the compass points and the page's own points drawn where they are, from which way the phone faces
// (its orientation sensor). Plain JavaScript; the AR that works on every phone, iPhone included, since Safari has no
// WebXR AR. Where there is no camera it draws on a plain ground; where there is no orientation sensor (a desktop) a
// drag looks around. With the sensor live, a sideways drag nudges the compass: phones read magnetic north, which
// can be ten degrees off true north, and lining a point up with the real thing (the sun) corrects it.
//   <tc-look></tc-look>
//   el.points = [{ id, label, az, alt, kind?: "sun" | "moon" | "dot" | "place", small?, note? }]   az clockwise from true north;
//                small draws a smaller mark and label (many points, as aircraft over a city)
//   el.lines = [{ id, points: [[az, alt], ...], color?, width?, dash?, alpha? }]   paths across the sky (an aircraft's last minutes),
//              drawn under the points, each in its own colour (any CSS colour; the sheet colour when left out) on an ink edge;
//              alpha (0 to 1, default 1) draws a line lighter, for marks that should not hide the picture;
//              fill (a CSS colour) and fillAlpha (default 0.35) fill the shape it closes, a ring as a disc
//   a child with slot="bar" sits in the bar with the widget's own buttons, so it stays in reach in full screen
//   bar="slot": in full screen only the page's slotted children show in the bar; the widget's own buttons (Stop,
//   Reset view, Ground, Level, the zoom) are hidden, for a page that offers them its own way (an app's three macro slots
//   and a drawer). The page drives them itself: el.zoom, el.reset(), the ground, level and labels attributes, and
//   removing `full` to leave full screen
//   zoom: a digital zoom, 1x to zoom-max (default 8): a pinch on the view, the 1x 2x 4x buttons, + and - on the keyboard, or
//   el.zoom = 3. The picture is enlarged about its middle and the drawing with it, so the overlay stays exact at any zoom
//   (the lens angle is divided by it). Fires `zoom` with { zoom } when it changes. zoom-min below 1 lets it zoom
//   out: the picture shrinks in the middle and the drawing runs on past its edges, up to 150 degrees across, with a ½x button
//   paths that pass behind the camera are cut where they leave the view, so one half behind the phone still runs to the
//   edge; and on iPhone the heading is the gyroscope's, anchored to the compass near the horizon, so it no
//   longer turns over when the phone points high
//   el.reset() (the Reset view button, shown when there is something to reset): the compass correction a drag or
//   alignTo() made is dropped, the zoom goes back to 1x, and a view with no sensor faces north again; fires `reset`
//   el.where(az, alt) says where a direction lands on the view now, { x, y } in CSS pixels, or null behind the camera
//   attributes: fov (degrees across the picture's long side, default 64), zoom-max, off (why the camera may not be used: said, and
//   the view is drawn on a plain ground; the orientation sensor is still asked for), labels ("always", the default; "tap":
//   the labels are hidden until a tap on the view shows them, and a tap hides them again; "never")
//   ground ("off", the default; "shade": the ground below the horizon shaded, the camera's picture still showing through;
//   "solid": the ground filled, so only the sky shows): the map-land token's colour, under the lines and the points. The
//   Ground button in the bar steps through the three and fires `ground` with { ground }, for the page to keep
//   smooth: seconds the view takes to follow the phone (about two thirds of the way in that time; default 0.06). A larger
//   one is calmer and lags more: a shaky hand and a jittery compass settle
//   points out of the picture on the same side share one arrow at their average place, with how many when more than one;
//   el.offView lists them as of the last frame, [{ arrow, count, ids }]
//   fires `look` with { az, alt } at most twice a second
//   level ("on" or "off", the default; the Level button steps it and fires `level` with { level }): the view,
//   picture and drawing together, turned so the horizon lies flat however the phone is twisted about the camera's line
//   of sight, easing out between 60 and 80 degrees up, where there is no horizon to keep level; the picture's corners show
//   avoid: a selector list of the page's things over the view; el.avoid takes
//   the same string (so a React prop works), or elements, selectors or rects ({ left, top, right, bottom } in client px) too. The chips keep clear of them, each along the one
//   axis that keeps its meaning: an altitude pill slides right along its line (not drawn past the middle), a compass
//   chip moves above or below what covers it with its tick drawn to it, an off-view arrow slides along its edge (else a
//   free corner). The bar's slotted things and the safe areas (--inset-t/r/b/l) are always kept clear. Read four times a
//   second, not every frame, each grown by 6px. el.chips: the last frame's chips, [{ kind: "alt" | "compass" | "arrow" |
//   "label", text, x, y, w, h }], the top left and size in client px, for a check that no chip meets a plate
//   the buttons and the read line follow a change at once: ground, level and labels set, or el.zoom, say so
//   before the next frame draws it (a slow phone's buttons answer, and a check does not race the frame clock)
//   el.snapshot(): the view as the reader sees it, as one JPEG, { blob, width, height }: the camera's picture, the
//   drawing and the line of words, drawn from the same pieces (a page cannot screenshot itself); el.frame(): the camera's own
//   frame at its own resolution, or null; el.state: everything the view is drawn from now, the camera's settings included
import { anchorHeading, clipPolygon, clipRuns, groundPolygon, levelTurn, minZoom, onScreen, orthonormal, screenTurn } from "./look-math.js";
import { t, onLang } from "../lib/copy.ts";

const css = `
:host { display: block; font-family: var(--sans, system-ui); color: var(--ink, #111); }
.view { position: relative; width: 100%; aspect-ratio: 3 / 4; max-height: 78vh; overflow: hidden; border-radius: 6px;
        background: var(--ink, #111); touch-action: none; cursor: grab; }
:host([full]) .view { position: fixed; inset: 0; z-index: 50; max-height: none; aspect-ratio: auto; border-radius: 0; }
video, canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
video { object-fit: cover; }
.bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 10px; }
:host([full]) .bar { position: fixed; left: 12px; right: 12px; bottom: max(12px, env(safe-area-inset-bottom)); z-index: 51; margin: 0; }
:host([full][bar="slot"]) .bar > :not(slot) { display: none; }
.inset { position: fixed; inset: 0; visibility: hidden; pointer-events: none; padding: var(--inset-t, 0) var(--inset-r, 0) var(--inset-b, 0) var(--inset-l, 0); box-sizing: border-box; }
button { min-height: 44px; padding: 8px 16px; font: 600 16px var(--sans, system-ui); border-radius: 4px; cursor: pointer;
         background: var(--ink, #111); color: var(--sheet, #fff); border: 1.5px solid var(--sheet, #fff); }
button.quiet { background: var(--sheet, #fff); color: var(--ink, #111); border-color: var(--ink, #111); }
button[hidden] { display: none; }
button:focus-visible { outline: 3px solid var(--c3, #e0a800); outline-offset: 2px; }   /* Every button shows focus */
button:active:not(:disabled) { transform: translateY(1px); }
.zoom { display: inline-flex; gap: 4px; align-items: center; }
.zoom button { min-width: 52px; padding: 8px 10px; }
.zoom button[aria-pressed="true"] { background: var(--sheet, #fff); color: var(--ink, #111); border-color: var(--ink, #111); box-shadow: inset 0 0 0 2px var(--ink, #111); }
.zoom .now { font: 700 16px var(--sans, system-ui); min-width: 3.5em; padding: 0 6px; font-variant-numeric: tabular-nums; }
:host([full]) .zoom .now { background: var(--sheet, #fff); color: var(--ink, #111); border-radius: 4px; padding: 10px 8px; }
video { transform-origin: 50% 50%; }
.read { font: 700 18px/1.4 var(--sans, system-ui); margin: 10px 0 0; }
:host([full]) .read { position: fixed; top: max(12px, env(safe-area-inset-top)); left: 12px; right: 12px; z-index: 51; margin: 0;
                      background: var(--sheet, #fff); padding: 8px 12px; border-radius: 4px; }
/* Read="off" keeps the words current (the words getter, the look-read event) but does not show them, so a page can
   show them its own way; ::part(read) styles the line where it is shown */
:host([read="off"]) .read { display: none; }
.note { font: 16px/1.45 var(--sans, system-ui); color: var(--mute, #667); margin: 8px 0 0; }
.note:empty { display: none; }
`;

const RAD = Math.PI / 180;
const norm = (d) => ((d % 360) + 360) % 360;
const GROUNDS = ["off", "shade", "solid"];
// the sixteen points, as keys: kit.w.abbr.<p> is the short name ("NE"), kit.w.dir.<p> the spoken one ("northeast")
const POINTS = ["n", "nne", "ne", "ene", "e", "ese", "se", "sse", "s", "ssw", "sw", "wsw", "w", "wnw", "nw", "nnw"];
const CARD = ["n", "ne", "e", "se", "s", "sw", "w", "nw"];
const named = (az) => t(`kit.w.dir.${POINTS[Math.round(norm(az) / 22.5) % 16]}`);

/** The W3C device orientation as a rotation matrix: device axes (x right, y up the screen, z out of it) in the earth's
 *  (x east, y north, z up), row by row. alpha is counter-clockwise from north. */
function matrix(a, b, g) {
  const cA = Math.cos(a * RAD), sA = Math.sin(a * RAD), cB = Math.cos(b * RAD), sB = Math.sin(b * RAD), cG = Math.cos(g * RAD), sG = Math.sin(g * RAD);
  return [cA * cG - sA * sB * sG, -cB * sA, cA * sG + cG * sA * sB,
          cG * sA + cA * sB * sG, cA * cB, sA * sG - cA * cG * sB,
          -cB * sG, sB, cB * cG];
}
/** A view straight along azimuth `az`, raised `alt`, upright: the same matrix a phone held that way gives. */
function aim(az, alt) {
  // the camera (device -z) looks along f; the screen's up (device y) is the sky side of it; right is f x up
  const f = [Math.sin(az * RAD) * Math.cos(alt * RAD), Math.cos(az * RAD) * Math.cos(alt * RAD), Math.sin(alt * RAD)];
  const up = [-Math.sin(az * RAD) * Math.sin(alt * RAD), -Math.cos(az * RAD) * Math.sin(alt * RAD), Math.cos(alt * RAD)];
  const r = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]];
  return [r[0], up[0], -f[0], r[1], up[1], -f[1], r[2], up[2], -f[2]];
}
const dir = (az, alt) => [Math.sin(az * RAD) * Math.cos(alt * RAD), Math.cos(az * RAD) * Math.cos(alt * RAD), Math.sin(alt * RAD)];

class TcLook extends HTMLElement {
  /** What the read line says now (where it faces, what is in view), shown or not (read="off") */
  get words() { return this.#lastSaid ?? ""; }
  #pts = []; #lines = []; #tapped = false; #R = aim(0, 10); #want = null; #nudge = 0; #raf = 0; #stream = null; #off = null; #live = false; #lastFrame = 0; #offView = [];
  #panAz = 0; #panAlt = 10; #lastSaid = ""; #lastLook = 0; #colors = null; #zoom = 1; #where = null; #ofs = null; #lev = 0; #levVec = [1, 0]; #vt = ""; #say = null; #offLang = null;
  #avoid = []; #keep = []; #keepAt = 0; #chips = []; #said = [];
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${css}</style>
      <div class="view" part="view"><video playsinline muted aria-hidden="true"></video><canvas role="img"></canvas></div>
      <p class="read" part="read" aria-live="polite"></p>
      <div class="bar">
        <button type="button" class="go"></button>
        <button type="button" class="quiet sensor" hidden></button>
        <button type="button" class="quiet full" hidden></button>
        <button type="button" class="quiet reset" hidden></button>
        <button type="button" class="quiet ground"></button>
        <button type="button" class="quiet level"></button>
        <slot name="bar"></slot>
        <button type="button" class="quiet stop" hidden></button>
        <span class="zoom" role="group">
          <button type="button" class="quiet" data-zoom="0.5" aria-pressed="false" hidden>½×</button>
          <button type="button" class="quiet" data-zoom="1" aria-pressed="true">1×</button>
          <button type="button" class="quiet" data-zoom="2" aria-pressed="false">2×</button>
          <button type="button" class="quiet" data-zoom="4" aria-pressed="false">4×</button>
          <span class="now" aria-live="polite">1×</span>
        </span>
      </div>
      <p class="note"></p>
      <div class="inset" aria-hidden="true"></div>`;
    this.$ = (s) => root.querySelector(s);
    this.$(".go").addEventListener("click", () => void this.start());
    this.$(".sensor").addEventListener("click", () => void this.#follow());
    this.$(".stop").addEventListener("click", () => this.stop());
    this.$(".reset").addEventListener("click", () => this.reset());
    this.$(".full").addEventListener("click", () => this.toggleAttribute("full"));
    this.$(".ground").addEventListener("click", () => {
      const next = GROUNDS[(GROUNDS.indexOf(this.#ground()) + 1) % GROUNDS.length];
      this.setAttribute("ground", next);
      this.dispatchEvent(new CustomEvent("ground", { detail: { ground: next } }));
    });
    this.$(".level").addEventListener("click", () => {
      const next = this.#levelOn() ? "off" : "on";
      this.setAttribute("level", next);
      this.dispatchEvent(new CustomEvent("level", { detail: { level: next } }));
    });
    for (const b of root.querySelectorAll(".zoom button")) b.addEventListener("click", () => { this.zoom = Number(b.dataset.zoom); });
    const v = this.$(".view");
    // one finger drags (looks around, or nudges the compass) and taps; two pinch the zoom
    let from = null, pinch = null;
    const fingers = new Map();
    const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    v.addEventListener("pointerdown", (e) => {
      try { v.setPointerCapture(e.pointerId); } catch { /* a pointer the browser no longer knows */ }
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 2) { pinch = { d: Math.max(1, spread()), zoom: this.#zoom }; if (from) from.moved = true; return; }
      if (fingers.size === 1) from = { x: e.clientX, y: e.clientY, az: this.#panAz, alt: this.#panAlt, nudge: this.#nudge, at: performance.now(), moved: false };
    });
    v.addEventListener("pointermove", (e) => {
      if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && fingers.size >= 2) { this.zoom = pinch.zoom * spread() / pinch.d; return; }
      if (!from || pinch) return;
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 8) from.moved = true;
      if (!from.moved || !v.hasPointerCapture(e.pointerId)) return;
      const per = this.#fovLong() / this.#zoom / Math.max(v.clientWidth, v.clientHeight);   // degrees a pixel, at this zoom
      if (this.#live) this.#nudge = from.nudge - (e.clientX - from.x) * per;
      else { this.#panAz = norm(from.az - (e.clientX - from.x) * per); this.#panAlt = Math.max(-80, Math.min(85, from.alt + (e.clientY - from.y) * per)); this.#want = aim(this.#panAz, this.#panAlt); }
    });
    const up = (e) => {
      fingers.delete(e.pointerId);
      if (fingers.size < 2) pinch = null;
      if (fingers.size > 0) { from = null; return; }   // the finger left after a pinch does not drag
      // a tap (no drag, under half a second) shows or hides the labels when the page asked for that
      if (e.type === "pointerup" && from && !from.moved && performance.now() - from.at < 500 && this.getAttribute("labels") === "tap") this.#tapped = !this.#tapped;
      from = null;
    };
    v.addEventListener("pointerup", up);
    v.addEventListener("pointercancel", up);
    // Safari's own page pinch, which touch-action alone does not stop there
    v.addEventListener("gesturestart", (e) => e.preventDefault());
    // a trackpad's pinch, or ctrl and the wheel
    v.addEventListener("wheel", (e) => { if (!e.ctrlKey) return; e.preventDefault(); this.zoom = this.#zoom * Math.exp(-e.deltaY / 200); }, { passive: false });
    v.tabIndex = 0;
    v.addEventListener("keydown", (e) => {
      if (e.key === "+" || e.key === "=") { e.preventDefault(); this.zoom = this.#zoom * 1.25; return; }
      if (e.key === "-" || e.key === "_") { e.preventDefault(); this.zoom = this.#zoom / 1.25; return; }
      const by = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key];
      if (!by) return;
      e.preventDefault();
      if (this.#live) { this.#nudge += by[0]; this.#resetShown(); return; }
      this.#panAz = norm(this.#panAz + by[0]); this.#panAlt = Math.max(-80, Math.min(85, this.#panAlt + by[1])); this.#want = aim(this.#panAz, this.#panAlt); this.#resetShown();
    });
  }
  /** The digital zoom, 1 to zoom-max: the picture and the drawing enlarged about the middle together. */
  get zoom() { return this.#zoom; }
  set zoom(v) {
    const max = Math.max(1, Number(this.getAttribute("zoom-max")) || 8);
    const z = Math.max(this.#minZoom(), Math.min(max, Number(v) || 1));
    const was = this.#zoom;
    this.#zoom = z >= 1 && Math.abs(z - Math.round(z)) < 0.04 ? Math.round(z) : Math.abs(z - 0.5) < 0.02 ? 0.5 : z;   // a pinch that ends near a whole zoom (or ½) lands on it
    this.#placeVideo();
    for (const b of this.shadowRoot.querySelectorAll(".zoom button")) b.setAttribute("aria-pressed", String(Math.abs(Number(b.dataset.zoom) - this.#zoom) < 0.05));
    const now = this.$(".zoom .now"); if (now) now.textContent = `${this.#zoom < 1 ? this.#zoom.toFixed(2).replace(/0$/, "") : this.#zoom < 10 && this.#zoom % 1 ? this.#zoom.toFixed(1) : this.#zoom}×`;
    this.#resetShown();
    if (this.#zoom !== was) { this.#sayNow(); this.dispatchEvent(new CustomEvent("zoom", { detail: { zoom: this.#zoom } })); }
  }
  static observedAttributes = ["ground", "level", "labels", "full"];
  /** The buttons and the read line say a change at once; the picture follows at the next frame */
  attributeChangedCallback(name) { if (name === "full") { void this.#wake(); return; } if (this.shadowRoot) { this.#chrome(); this.#sayNow(); } }
  // The screen stays awake while the camera runs in full screen, so an app need not hold a lock of its own. The browser
  // lets a lock go when the page is hidden; it is taken again when the page shows, if still wanted.
  #lock = null;
  #onShow = () => { if (document.visibilityState === "visible") void this.#wake(); };
  async #wake() {
    const want = this.hasAttribute("full") && !!this.#stream && this.isConnected;
    if (!want) { const l = this.#lock; this.#lock = null; document.removeEventListener("visibilitychange", this.#onShow); try { await l?.release(); } catch { /* gone already */ } return; }
    document.addEventListener("visibilitychange", this.#onShow);
    if ((this.#lock && !this.#lock.released) || !("wakeLock" in navigator) || document.visibilityState !== "visible") return;
    try { this.#lock = await navigator.wakeLock.request("screen"); } catch { this.#lock = null; /* refused (battery saver): the screen may sleep */ }
  }
  #chrome() {
    const gb = this.$(".ground"), gl = t(`kit.w.look.ground.${this.#ground()}`);
    if (gb.textContent !== gl) gb.textContent = gl;
    const lb = this.$(".level"), ll = t(this.#levelOn() ? "kit.w.look.levelOn" : "kit.w.look.levelOff");
    if (lb.textContent !== ll || lb.getAttribute("aria-pressed") !== String(this.#levelOn())) { lb.textContent = ll; lb.setAttribute("aria-pressed", String(this.#levelOn())); }
  }
  /** The page's things over the view that the chips keep clear of: elements or client rects. */
  get avoid() { return this.#avoid; }
  set avoid(v) {
    // a string is the selector list, the same as the attribute (React 19 sets a prop as this property)
    if (typeof v === "string") { if (v.trim()) this.setAttribute("avoid", v); else this.removeAttribute("avoid"); this.#keepAt = 0; return; }
    this.#avoid = Array.isArray(v) ? v : v ? [v] : []; this.#keepAt = 0;
  }
  /** The chips drawn in the last frame, in client px: [{ kind, text, x, y, w, h }] (x, y the top left). */
  get chips() { return this.#chips; }
  /** What the chips keep clear of, in the canvas's px: the avoid attribute's and property's, the bar's slotted things,
   *  the safe areas; read at most four times a second, each grown by 6px */
  #keepOut(cr, W, H) {
    const now = performance.now();
    if (now - this.#keepAt < 250) return this.#keep;
    this.#keepAt = now;
    const sx = W / (cr.width || W), sy = H / (cr.height || H), out = [];
    const add = (l, t, r, b) => {
      const x0 = (l - cr.left) * sx - 6, y0 = (t - cr.top) * sy - 6, x1 = (r - cr.left) * sx + 6, y1 = (b - cr.top) * sy + 6;
      if (x1 > 0 && y1 > 0 && x0 < W && y0 < H && x1 - x0 > 12 && y1 - y0 > 12) out.push({ l: x0, t: y0, r: x1, b: y1 });
    };
    const el = (e) => { if (!e || !e.isConnected) return; for (const q of e.getClientRects()) add(q.left, q.top, q.right, q.bottom); };
    const sel = this.getAttribute("avoid");
    const root = this.getRootNode(), scope = root.querySelectorAll ? root : document;
    if (sel) { try { for (const e of scope.querySelectorAll(sel)) el(e); } catch { /* a bad selector keeps nothing out */ } }
    for (const a of this.#avoid) {
      if (typeof a === "string") { try { for (const e of scope.querySelectorAll(a)) el(e); } catch { /* a bad selector keeps nothing out */ } }
      else if (a instanceof Element) el(a);
      else if (a && typeof a === "object") { const l = a.left ?? a.x, t = a.top ?? a.y, r = a.right ?? (l + (a.width ?? 0)), b = a.bottom ?? (t + (a.height ?? 0)); if ([l, t, r, b].every(Number.isFinite)) add(l, t, r, b); }
    }
    for (const e of this.querySelectorAll(':scope > [slot="bar"]')) el(e);
    const ins = getComputedStyle(this.$(".inset")), vw = innerWidth, vh = innerHeight, n = (v) => parseFloat(v) || 0;
    const it = n(ins.paddingTop), ir = n(ins.paddingRight), ib = n(ins.paddingBottom), il = n(ins.paddingLeft);
    // the strips are the screen's edges: they only matter where the view runs to them (full screen)
    if (it) add(-1e4, -1e4, 1e4 + vw, it - 6); if (ib) add(-1e4, vh - ib + 6, 1e4 + vw, 1e4 + vh);
    if (il) add(-1e4, -1e4, il - 6, 1e4 + vh); if (ir) add(vw - ir + 6, -1e4, 1e4 + vw, 1e4 + vh);
    return (this.#keep = out);
  }
  /** The read line, from the last frame's points in view and the view's zoom and facing now */
  #sayNow() {
    if (!this.shadowRoot || !this.#where) return;
    const said = this.#said, at = this.facing;
    const zoom = this.#zoom > 1 ? t("kit.w.look.zoomIn", { z: Math.round(this.#zoom * 10) / 10 }) : this.#zoom < 1 ? t("kit.w.look.zoomOut", { z: Math.round(this.#zoom * 100) / 100 }) : "";
    const where = t(at.alt < 0 ? "kit.w.look.facingDown" : "kit.w.look.facingUp", { dir: named(at.az), alt: Math.abs(Math.round(at.alt / 5) * 5), zoom });
    const words = `${where}${said.length ? ` ${t("kit.w.look.inView", { list: said.map((p) => p.label).join(", ") })}` : ""}`;
    if (words !== this.#lastSaid) {
      this.#lastSaid = words; this.$(".read").textContent = words;
      this.dispatchEvent(new CustomEvent("look-read", { detail: { words } }));   // For a page that shows them itself
    }
  }
  #minZoom() { return minZoom(this.#fovLong(), this.getAttribute("zoom-min")); }
  /** Where a direction in the sky lands on the view now, in CSS pixels from its top left, or null behind the camera. */
  where(az, alt) { const p = this.#where?.(az, alt); return p && p.ahead ? { x: p.x, y: p.y } : null; }
  get points() { return this.#pts; }
  set points(v) { this.#pts = Array.isArray(v) ? v : []; }
  get lines() { return this.#lines; }
  /** The arrows drawn for points out of the picture as of the last frame: [{ arrow, count, ids }], one a side. */
  get offView() { return this.#offView; }
  set lines(v) { this.#lines = Array.isArray(v) ? v : []; }
  /** Whether the labels are shown now: always, unless labels="never", or labels="tap" and no tap has shown them. */
  get labelsShown() { const m = this.getAttribute("labels"); return m === "never" ? false : m === "tap" ? this.#tapped : true; }
  /** Which way the view faces now, with the reader's compass correction. */
  get facing() { const r = this.#raw(); return { az: norm(r.az + (this.#live ? this.#nudge : 0)), alt: r.alt }; }
  #raw() { const c = [-this.#R[2], -this.#R[5], -this.#R[8]]; return { az: norm(Math.atan2(c[0], c[1]) / RAD), alt: Math.asin(Math.max(-1, Math.min(1, c[2]))) / RAD }; }
  /** The compass correction a drag made, in degrees. */
  get nudge() { return this.#nudge; }
  set nudge(v) { this.#nudge = Number(v) || 0; this.#resetShown(); }
  /** Reset view shows when there is something to reset, at once, not at the next frame */
  #resetShown() { const rb = this.$(".reset"), off = !this.changed; if (rb.hidden !== off) rb.hidden = off; }
  /** Turn the compass so the view's centre is at `az`: the reader is pointing the phone at a thing known to be there. */
  alignTo(az) { this.#nudge = norm(az - this.#raw().az + 180) - 180; this.#resetShown(); }
  /** Back to the view as the phone's sensors read it: no compass correction, 1x, and north again where there is no sensor. */
  reset() {
    this.#nudge = 0;
    this.zoom = 1;
    if (!this.#live) { this.#panAz = 0; this.#panAlt = 10; this.#want = aim(this.#panAz, this.#panAlt); }
    this.#resetShown();
    this.dispatchEvent(new CustomEvent("reset"));
  }
  /** Whether the view differs from what the sensors read: a compass correction, a zoom, or a drag where there is no sensor. */
  get changed() { return Math.abs(this.#nudge) > 0.05 || this.#zoom !== 1 || (!this.#live && (this.#panAz !== 0 || this.#panAlt !== 10)); }

  /** The view as the reader sees it now, as one image: the camera's picture placed as the view places it (covering,
   *  zoomed about the middle), the drawing over it, and the line of words at the top when `read` is true. A web page
   *  cannot take a screenshot of itself, so this is drawn from the same pieces. Resolves { blob, width, height }. */
  async snapshot({ type = "image/jpeg", quality = 0.92, read = true } = {}) {
    const cv = this.$("canvas"), v = this.$(".view"), vid = this.$("video");
    const W = v.clientWidth, H = v.clientHeight, sx = cv.width / (W || 1);
    const out = document.createElement("canvas"); out.width = cv.width; out.height = cv.height;
    const g = out.getContext("2d"), T = this.#tokens();
    g.fillStyle = T.ink; g.fillRect(0, 0, out.width, out.height);
    const vw = vid.videoWidth, vh = vid.videoHeight;
    if (vw && vh && vid.srcObject) {
      const s = Math.max(W / vw, H / vh) * this.#zoom, dw = vw * s, dh = vh * s;
      g.save(); g.translate((W / 2) * sx, (H / 2) * sx); g.rotate(-this.#lev);   // turned as the view shows it when levelled
      g.drawImage(vid, (-dw / 2) * sx, (-dh / 2) * sx, dw * sx, dh * sx);
      g.restore();
    }
    g.drawImage(cv, 0, 0);
    const words = this.$(".read").textContent;
    if (read && words) {
      const px = Math.round(16 * sx), pad = Math.round(8 * sx);
      g.font = `700 ${px}px ${T.sans}`; g.textBaseline = "top";
      const lines = [], max = out.width - 4 * pad;
      let line = "";
      for (const w of words.split(" ")) { const t = line ? `${line} ${w}` : w; if (g.measureText(t).width > max && line) { lines.push(line); line = w; } else line = t; }
      if (line) lines.push(line);
      g.fillStyle = T.sheet; g.globalAlpha = 0.9; g.fillRect(pad, pad, out.width - 2 * pad, lines.length * px * 1.35 + 2 * pad); g.globalAlpha = 1;
      g.fillStyle = T.ink; lines.forEach((l, i) => g.fillText(l, 2 * pad, 2 * pad + i * px * 1.35));
    }
    const blob = await new Promise((r) => out.toBlob(r, type, quality));
    return { blob, width: out.width, height: out.height };
  }
  /** The camera's own frame now, at the camera's resolution, nothing drawn on it; null with no camera. Resolves
   *  { blob, width, height }. */
  async frame({ type = "image/jpeg", quality = 0.92 } = {}) {
    const vid = this.$("video"), vw = vid.videoWidth, vh = vid.videoHeight;
    if (!vw || !vh || !vid.srcObject) return null;
    const out = document.createElement("canvas"); out.width = vw; out.height = vh;
    out.getContext("2d").drawImage(vid, 0, 0);
    const blob = await new Promise((r) => out.toBlob(r, type, quality));
    return { blob, width: vw, height: vh };
  }
  /** Everything the view is drawn from now: the eased orientation matrix (device to earth, row by row), which way it
   *  faces, the correction, the zoom, the lens angle, the steadiness, the screen's turn, the view's and the camera's
   *  sizes, and the camera's own settings and capabilities as the browser reports them. */
  get state() {
    const v = this.$(".view"), vid = this.$("video"), track = this.#stream?.getVideoTracks?.()[0];
    const safe = (f) => { try { return f(); } catch { return null; } };
    return {
      R: [...this.#R], facing: this.facing, nudge: this.#nudge, zoom: this.#zoom, fov_long: this.#fovLong(), live: this.#live,
      smooth: Number(this.getAttribute("smooth")) || 0.06, ground: this.#ground(), level: this.#levelOn(), level_turn_deg: this.#lev / RAD, labels: this.labelsShown, full: this.hasAttribute("full"),
      screen_turn: screenTurn(), view: { width: v.clientWidth, height: v.clientHeight, dpr: Math.min(2, window.devicePixelRatio || 1) },
      video: vid.videoWidth ? { width: vid.videoWidth, height: vid.videoHeight } : null,
      camera: track ? { label: track.label, settings: safe(() => track.getSettings()), capabilities: safe(() => track.getCapabilities?.() ?? null), constraints: safe(() => track.getConstraints()) } : null,
      off_view: this.#offView, words: this.$(".read").textContent,
    };
  }

  /** every word on it, in the reader's language (again when the language changes); the bar's Ground and Level, the
   *  read-out and the pills follow on the next frame */
  #words() {
    const w = (k) => t(`kit.w.look.${k}`);
    this.$("canvas").setAttribute("aria-label", w("view"));
    this.$(".go").textContent = this.getAttribute("off") ? w("follow") : w("go");
    this.$(".sensor").textContent = w("follow");
    this.$(".full").textContent = w("full");
    this.$(".reset").textContent = w("reset");
    this.$(".stop").textContent = w("stop");
    this.$(".ground").setAttribute("aria-label", w("groundLabel"));
    this.$(".level").setAttribute("aria-label", w("levelLabel"));
    this.$(".zoom").setAttribute("aria-label", w("zoom"));
    if (this.#say) this.#note(this.#say);
    this.#chrome(); this.#sayNow();
  }

  connectedCallback() {
    this.#words();
    this.#offLang = onLang(() => this.#words());
    const off = this.getAttribute("off");
    if (off) this.$(".note").textContent = off;
    if (!window.DeviceOrientationEvent) this.#note("noSensor");
    else if (typeof window.DeviceOrientationEvent.requestPermission !== "function") void this.#follow(true);
    this.#want = aim(this.#panAz, this.#panAlt);
    this.#loop();
  }
  disconnectedCallback() { this.stop(); void this.#wake(); cancelAnimationFrame(this.#raf); this.#off?.(); this.#offLang?.(); this.#offLang = null; }

  async start() {
    this.#note(null);
    // first, while the tap still counts: iPhone asks for the orientation sensor only inside one
    if (window.DeviceOrientationEvent && !this.#live) await this.#follow();
    if (this.getAttribute("off")) { this.#note(null); this.$(".note").textContent = this.getAttribute("off"); }
    else if (!(navigator.mediaDevices?.getUserMedia)) { this.#note("noCamera"); }
    else {
      try {
        this.#stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
        const v = this.$("video");
        v.srcObject = this.#stream;
        await v.play().catch(() => {});
      } catch (e) {
        this.#note(e && e.name === "NotAllowedError" ? "refused" : "failed");
      }
    }
    this.$(".go").hidden = true;
    this.$(".stop").hidden = false;
    this.$(".full").hidden = false;
    void this.#wake();
  }
  stop() {
    this.#stream?.getTracks().forEach((t) => t.stop());
    this.#stream = null;
    const v = this.$("video"); if (v) v.srcObject = null;
    this.removeAttribute("full");
    if (this.$(".go")) { this.$(".go").hidden = false; this.$(".stop").hidden = true; this.$(".full").hidden = true; }
  }

  async #follow(quiet = false) {
    const D = window.DeviceOrientationEvent;
    if (!D) return;
    if (typeof D.requestPermission === "function") {
      try { if ((await D.requestPermission()) !== "granted") { this.#note("denied"); this.$(".sensor").hidden = false; return; } }
      catch { this.$(".sensor").hidden = false; if (!quiet) this.#note("tapFollow"); return; }
    }
    this.$(".sensor").hidden = true;
    let got = false;
    const on = (e) => {
      if (e.beta == null || e.gamma == null) return;
      // iPhone: alpha starts wherever the phone pointed; its compass heading is the true turn (clockwise, magnetic)
      let a = e.absolute || e.type === "deviceorientationabsolute" ? e.alpha : null;
      if (typeof e.webkitCompassHeading === "number" && e.webkitCompassHeading >= 0) {
        // the compass turns over as the phone points high; the gyroscope's alpha does not: alpha, anchored to the compass
        // while the camera is near the horizon (look-math.js anchorHeading)
        const elev = Math.asin(Math.max(-1, Math.min(1, Math.cos(e.beta * RAD) * Math.cos(e.gamma * RAD)))) / -RAD;
        const h = e.alpha == null ? { a: 360 - e.webkitCompassHeading, ofs: null } : anchorHeading(this.#ofs, 360 - e.webkitCompassHeading, e.alpha, elev);
        a = h.a; this.#ofs = h.ofs;
      }
      if (a == null) return;
      got = true; this.#live = true;
      this.#want = matrix(a, e.beta, e.gamma);
    };
    const type = "ondeviceorientationabsolute" in window ? "deviceorientationabsolute" : "deviceorientation";
    addEventListener(type, on);
    this.#off = () => removeEventListener(type, on);
    setTimeout(() => { if (!got && !quiet) this.#note("noCompass"); }, 2500);
  }

  /** the line under it, by its key (kit.w.look.<k>); null for none */
  #note(k) { this.#say = k ?? null; this.$(".note").textContent = k ? t(`kit.w.look.${k}`) : ""; }
  #levelOn() { return this.getAttribute("level") === "on"; }
  /** The picture turned with the view when it is levelled, and enlarged by the zoom, about its middle. */
  #placeVideo() {
    const t = `${Math.abs(this.#lev) > 1e-4 ? `rotate(${(-this.#lev).toFixed(5)}rad) ` : ""}${this.#zoom === 1 ? "" : `scale(${this.#zoom})`}`.trim();
    if (t === this.#vt) return;
    this.#vt = t;
    const vid = this.$("video"); if (vid) vid.style.transform = t;
  }
  #ground() { const g = this.getAttribute("ground"); return GROUNDS.includes(g) ? g : "off"; }
  #fovLong() { return Math.max(20, Math.min(120, Number(this.getAttribute("fov")) || 64)); }
  #tokens() {
    if (this.#colors && this.#colorsAt > performance.now() - 2000) return this.#colors;
    const s = getComputedStyle(this), g = (n, d) => s.getPropertyValue(n).trim() || d;
    this.#colorsAt = performance.now();
    return (this.#colors = { ink: g("--ink", "#111"), sheet: g("--sheet", "#fff"), sun: g("--c2", "#b8741a"), alert: g("--alert", "#b3261e"), land: g("--map-land", "#5b6b4a"), sans: g("--sans", "system-ui") });
  }
  #colorsAt = 0;

  #loop() {
    const draw = () => { this.#raf = requestAnimationFrame(draw); this.#draw(); };
    this.#raf = requestAnimationFrame(draw);
  }

  #draw() {
    // ease toward the newest orientation, element by element (no angle wraps in a matrix), so a shaky hand is calm
    // time-based, so a slow frame does not jump: k is how far toward it this frame goes, from the smooth time constant
    const at0 = performance.now(), dt = this.#lastFrame ? Math.min(0.25, (at0 - this.#lastFrame) / 1000) : 1 / 60; this.#lastFrame = at0;
    const tau = this.#live ? Math.max(0.01, Math.min(3, Number(this.getAttribute("smooth")) || 0.06)) : 0.024;
    const k = 1 - Math.exp(-dt / tau);
    if (this.#want) { for (let i = 0; i < 9; i++) this.#R[i] += (this.#want[i] - this.#R[i]) * k; this.#R = orthonormal(this.#R); }
    const cv = this.$("canvas"), v = this.$(".view");
    const W = v.clientWidth, H = v.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!W || !H) return;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const c = cv.getContext("2d"); if (!c) return;
    const T = this.#tokens();
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    // the picture covers the view: its long side spans the camera's field of view; so does a plain view's
    const vid = this.$("video"), vw = vid.videoWidth, vh = vid.videoHeight;
    const long = vw && vh ? Math.max(vw, vh) * Math.max(W / vw, H / vh) : Math.max(W, H);
    const f = (long / 2 / Math.tan((this.#fovLong() / 2) * RAD)) * this.#zoom;   // the digital zoom enlarges about the middle
    const turn0 = this.#live ? screenTurn() * RAD : 0;   // not screen.orientation.angle as it is: Safari has had it wrong (look-math.js)
    // Level: the view, picture and drawing, turned together so the horizon lies flat (look-math.js levelTurn), eased
    // as a direction (no wrap at half a turn) a little slower than the view follows the phone, and back to none when off
    const want = this.#levelOn() ? levelTurn(this.#R, turn0) : 0, kl = 1 - Math.exp(-dt / Math.max(0.15, 2 * tau));
    this.#levVec = [this.#levVec[0] + (Math.cos(want) - this.#levVec[0]) * kl, this.#levVec[1] + (Math.sin(want) - this.#levVec[1]) * kl];
    this.#lev = Math.hypot(this.#levVec[0], this.#levVec[1]) > 1e-6 ? Math.atan2(this.#levVec[1], this.#levVec[0]) : 0;
    this.#placeVideo();
    this.#chrome();
    const turn = turn0 + this.#lev;
    const R = this.#R, nud = this.#live ? this.#nudge : 0;
    const project = (az, alt) => {
      const w = dir(az - nud, alt);
      const x = R[0] * w[0] + R[3] * w[1] + R[6] * w[2], y = R[1] * w[0] + R[4] * w[1] + R[7] * w[2], z = R[2] * w[0] + R[5] * w[1] + R[8] * w[2];
      const { sx, sy } = onScreen(x, y, turn);
      return { x: W / 2 + (sx / -z) * f, y: H / 2 - (sy / -z) * f, ahead: z < -0.05, sx, sy };
    };
    this.#where = project;
    // a direction in the camera's axes, and a point there on the screen: for paths cut where they leave the view
    const cam = (az, alt) => { const w = dir(az - nud, alt); return [R[0] * w[0] + R[3] * w[1] + R[6] * w[2], R[1] * w[0] + R[4] * w[1] + R[7] * w[2], R[2] * w[0] + R[5] * w[1] + R[8] * w[2]]; };
    const scr = (p) => { const { sx, sy } = onScreen(p[0], p[1], turn); return [W / 2 + (sx / -p[2]) * f, H / 2 - (sy / -p[2]) * f]; };
    const trace = (pts, closed) => {
      c.beginPath();
      const at = pts.map(([az, alt]) => cam(az, alt));
      if (closed) { const poly = clipPolygon(at); poly.forEach((p, i) => { const [x, y] = scr(p); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); if (poly.length) c.closePath(); return poly.length > 0; }
      const runs = clipRuns(at);
      for (const run of runs) run.forEach((p, i) => { const [x, y] = scr(p); if (i) c.lineTo(x, y); else c.moveTo(x, y); });
      return runs.length > 0;
    };
    const inView = (p) => p.ahead && p.x > -40 && p.x < W + 40 && p.y > -40 && p.y < H + 40;

    // the ground, under everything else: the screen below the horizon's line, shaded or filled
    const ground = this.#ground();
    if (ground !== "off") {
      const poly = groundPolygon(R, turn, f, W, H);
      if (poly.length) {
        c.beginPath(); poly.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
        c.fillStyle = T.land; c.globalAlpha = ground === "solid" ? 1 : 0.5; c.fill(); c.globalAlpha = 1;
      }
    }
    // the horizon, and the sky's lines every 30 degrees up
    const circle = (alt) => Array.from({ length: 181 }, (_, i) => [i * 2, alt]);
    const line = (alt, width, dash) => {
      trace(circle(alt), false);
      c.setLineDash(dash); c.lineWidth = width + 3; c.strokeStyle = T.ink; c.globalAlpha = 0.55; c.stroke();
      c.lineWidth = width; c.strokeStyle = T.sheet; c.globalAlpha = 1; c.stroke(); c.setLineDash([]);
    };
    line(0, 2.5, []);
    line(30, 1, [6, 8]); line(60, 1, [6, 8]);
    // the chips, kept clear of the page's things over the view and listed for el.chips in client px
    const cr = cv.getBoundingClientRect(), keep = [...this.#keepOut(cr, W, H)], chips = [];
    const meets = (x, y, w, h) => keep.find((k) => x - w / 2 < k.r && x + w / 2 > k.l && y - h / 2 < k.b && y + h / 2 > k.t);
    const size = (text, big, small) => { c.font = `700 ${small ? 13 : big ? 20 : 16}px ${T.sans}`; return { w: c.measureText(text).width + (small ? 10 : 16), h: small ? 21 : big ? 30 : 26 }; };
    const pill = (text, x, y, big, inside = false, small = false, kind = "label") => {
      const { w, h } = size(text, big, small);
      if (inside) { x = Math.max(w / 2 + 6, Math.min(W - w / 2 - 6, x)); y = Math.max(h / 2 + 6, Math.min(H - h / 2 - 6, y)); }
      c.fillStyle = T.sheet; c.strokeStyle = T.ink; c.lineWidth = 1.5;
      c.beginPath(); c.roundRect ? c.roundRect(x - w / 2, y - h / 2, w, h, 5) : c.rect(x - w / 2, y - h / 2, w, h); c.fill(); c.stroke();
      c.fillStyle = T.ink; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, x, y + 1);
      if (kind !== "label") keep.push({ l: x - w / 2 - 4, t: y - h / 2 - 4, r: x + w / 2 + 4, b: y + h / 2 + 4 });   // The next chip keeps clear of this one
      chips.push({ kind, text, x: cr.left + ((x - w / 2) * cr.width) / W, y: cr.top + ((y - h / 2) * cr.height) / H, w: (w * cr.width) / W, h: (h * cr.height) / H });
    };
    // an altitude pill keeps its y (the line): it slides right past what covers it, and is left out past the middle
    for (const alt of [30, 60]) {
      const p = project(this.facing.az, alt); if (!inView(p)) continue;
      const text = t("kit.w.look.up", { alt }), { w, h } = size(text, false, false), y = Math.max(h / 2 + 6, Math.min(H - h / 2 - 6, p.y));
      let x = w / 2 + 6;
      for (let n = 0; n < 6; n++) { const k = meets(x, y, w, h); if (!k) break; x = k.r + w / 2; }
      if (x <= W / 2 && !meets(x, y, w, h)) pill(text, x, y, false, false, false, "alt");   // at the left edge, clear of the points
    }
    // a compass chip keeps its x (the direction): above or below what covers it, its tick drawn to it
    for (let i = 0; i < 8; i++) {
      const p = project(i * 45, 0); if (!inView(p)) continue;
      const text = t(`kit.w.abbr.${CARD[i]}`), big = i % 2 === 0, { w, h } = size(text, big, false);
      let y = p.y + 24;
      for (let n = 0; n < 4; n++) { const k = meets(p.x, y, w, h); if (!k) break; y = (k.t + k.b) / 2 > p.y ? k.t - h / 2 : k.b + h / 2; }
      const clear = !meets(p.x, y, w, h) && y > h / 2 && y < H - h / 2;
      c.fillStyle = T.sheet; c.fillRect(p.x - 1.5, p.y - 10, 3, 20);
      if (!clear) continue;
      if (Math.abs(y - (p.y + 24)) > 1) { c.fillRect(p.x - 0.75, Math.min(p.y, y), 1.5, Math.abs(y - p.y)); }
      pill(text, p.x, y, big, false, false, "compass");
    }

    // the page's lines: paths across the sky, each in its colour on an ink edge, broken where they pass behind the camera
    for (const ln of this.#lines) {
      if (!Array.isArray(ln.points) || ln.points.length < 2) continue;
      // a filled ring is cut as a shape, so its fill stays inside; an open path as pieces, each run to the view's edge
      if (!trace(ln.points, !!ln.fill)) continue;
      const width = Number(ln.width) || 3, a = ln.alpha == null ? 1 : Math.max(0, Math.min(1, Number(ln.alpha)));
      if (ln.fill) { c.fillStyle = ln.fill; c.globalAlpha = Math.max(0, Math.min(1, ln.fillAlpha == null ? 0.35 : Number(ln.fillAlpha))); c.fill(); c.globalAlpha = 1; }
      c.setLineDash(Array.isArray(ln.dash) ? ln.dash : []);
      c.lineWidth = width + 3; c.strokeStyle = T.ink; c.globalAlpha = 0.55 * a; c.stroke();
      c.lineWidth = width; c.strokeStyle = ln.color || T.sheet; c.globalAlpha = a; c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
    }

    // the page's points; those out of the picture get a pill at its edge, pointing the way
    const said = [];
    const labels = this.labelsShown;
    const away = { "→": [], "←": [], "↑": [], "↓": [] };   // those out of the picture, by the way to turn
    for (const pt of this.#pts) {
      const p = project(pt.az, pt.alt);
      if (inView(p)) {
        const r = pt.kind === "sun" ? 18 : pt.kind === "moon" ? 15 : pt.small ? 5 : 7;
        c.beginPath(); c.arc(p.x, p.y, r, 0, 2 * Math.PI);
        c.fillStyle = pt.kind === "sun" ? T.sun : pt.kind === "moon" ? T.sheet : pt.kind === "place" ? T.alert : T.sheet;
        c.globalAlpha = pt.kind === "dot" ? 0.85 : 1; c.fill(); c.globalAlpha = 1;
        c.lineWidth = 2.5; c.strokeStyle = T.ink; c.stroke();
        if (pt.kind === "moon" && typeof pt.lit === "number") {   // the dark part, roughly
          c.save(); c.beginPath(); c.arc(p.x, p.y, r - 1, 0, 2 * Math.PI); c.clip();
          c.fillStyle = T.ink; c.globalAlpha = 0.8;
          c.beginPath(); c.ellipse(p.x + (pt.waxing ? -1 : 1) * (2 * pt.lit) * r, p.y, r, r, 0, 0, 2 * Math.PI); c.fill(); c.restore();
        }
        if (pt.label && labels) pill(pt.label, p.x, p.y - r - (pt.small ? 14 : 18), pt.kind !== "dot", false, !!pt.small);
        if (pt.kind !== "dot") said.push(pt);
      } else if (pt.kind !== "dot") {
        // which way to turn: from the middle of the picture toward the point. One behind the camera is turned to sideways,
        // the short way round (its side is the sign of its x across the screen; it was flipped, so a point behind and to the
        // right said turn left), at the edge, as high as it is
        let x, y, arrow;
        if (p.ahead) {
          const dx = p.sx, dy = p.sy, k = Math.min((W / 2 - 70) / Math.abs(dx || 1e-6), (H / 2 - 40) / Math.abs(dy || 1e-6));
          x = W / 2 + dx * k; y = H / 2 - dy * k;
          arrow = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "→" : "←") : (dy > 0 ? "↑" : "↓");
        } else {
          const right = p.sx >= 0;
          x = right ? W - 70 : 70; y = H / 2 - Math.max(-1, Math.min(1, p.sy)) * (H / 2 - 40);
          arrow = right ? "→" : "←";
        }
        away[arrow].push({ pt, x, y });
      }
    }
    // one arrow a side, at the average place of what is that way; with how many, when more than one
    this.#offView = [];
    for (const [arrow, all] of Object.entries(away)) {
      if (!all.length) continue;
      this.#offView.push({ arrow, count: all.length, ids: all.map((o) => o.pt.id) });
      const x = all.reduce((a, o) => a + o.x, 0) / all.length, y = all.reduce((a, o) => a + o.y, 0) / all.length, one = all[0].pt;
      const text = all.length > 1 ? String(all.length) : labels && one.label ? one.label : "";
      const chip = text ? (arrow === "←" || arrow === "↑" ? `${arrow} ${text}` : `${text} ${arrow}`) : arrow, small = text ? (all.length > 1 ? false : !!one.small) : true;
      // Along its own edge to the nearest free place (y for left and right, x for up and down), else a free corner
      const { w, h } = size(chip, false, small);
      let px = Math.max(w / 2 + 6, Math.min(W - w / 2 - 6, x)), py = Math.max(h / 2 + 6, Math.min(H - h / 2 - 6, y));
      if (meets(px, py, w, h)) {
        const side = arrow === "←" || arrow === "→", lo = side ? h / 2 + 6 : w / 2 + 6, hi = side ? H - h / 2 - 6 : W - w / 2 - 6, from = side ? py : px;
        let found = null;
        for (let d = 4; d <= hi - lo && !found; d += 4) for (const q of [from - d, from + d]) if (q >= lo && q <= hi && !meets(side ? px : q, side ? q : py, w, h)) { found = q; break; }
        if (found != null) { if (side) py = found; else px = found; }
        else {
          const corners = [[w / 2 + 6, h / 2 + 6], [W - w / 2 - 6, h / 2 + 6], [w / 2 + 6, H - h / 2 - 6], [W - w / 2 - 6, H - h / 2 - 6]].filter(([cx, cy]) => !meets(cx, cy, w, h));
          corners.sort((m, n) => Math.hypot(m[0] - px, m[1] - py) - Math.hypot(n[0] - px, n[1] - py));
          if (corners[0]) [px, py] = corners[0];
        }
      }
      pill(chip, px, py, false, true, small, "arrow");
    }
    // the middle of the picture
    c.strokeStyle = T.sheet; c.lineWidth = 2; c.beginPath(); c.moveTo(W / 2 - 12, H / 2); c.lineTo(W / 2 + 12, H / 2); c.moveTo(W / 2, H / 2 - 12); c.lineTo(W / 2, H / 2 + 12); c.stroke();

    // in words, when it changes: which way, how high, what is in the picture
    this.#chips = chips; this.#said = said; this.#sayNow();
    const at = this.facing;
    this.#resetShown();
    const half = this.$('.zoom button[data-zoom="0.5"]'), noHalf = this.#minZoom() > 0.5; if (half.hidden !== noHalf) half.hidden = noHalf;
    const now = performance.now();
    if (now - this.#lastLook > 500) { this.#lastLook = now; this.dispatchEvent(new CustomEvent("look", { detail: { az: at.az, alt: at.alt } })); }
  }
}

if (!customElements.get("tc-look")) customElements.define("tc-look", TcLook);
