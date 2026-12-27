// <tc-measure>: a tape measure through the camera, in real AR (WebXR: immersive-ar with hit-test). Point at a floor,
// a table or a wall until the ring sits on it, tap to drop a point, tap again for the next: each stretch is measured
// in feet and inches and in metres. Chrome on an Android phone with Google Play Services for AR has it; Safari on
// iPhone has no WebXR AR, so there it says so and stays a button that is not there. Plain JavaScript, no 3D library:
// the system draws the camera, the page clears its own layer each frame, and the marks are SVG in the DOM overlay,
// placed by projecting each point through the view's own matrices.
//   <tc-measure></tc-measure>     .stretches is metres, one per pair of points; fires `measure` with { stretches }
import { t, onLang } from "../lib/copy.ts";

const css = `
:host { display: block; font-family: var(--sans, system-ui); color: var(--ink, #111); }
button { min-height: 44px; padding: 8px 16px; font: 600 16px var(--sans, system-ui); border-radius: 4px; cursor: pointer;
         background: var(--ink, #111); color: var(--sheet, #fff); border: 1.5px solid var(--sheet, #fff); }
button.quiet { background: var(--sheet, #fff); color: var(--ink, #111); border-color: var(--ink, #111); }
button[hidden] { display: none; }
button:focus-visible { outline: 3px solid var(--c3, #e0a800); outline-offset: 2px; }   /* Every button shows focus */
button:active:not(:disabled) { transform: translateY(1px); }
.note { font: 16px/1.45 var(--sans, system-ui); color: var(--mute, #667); margin: 8px 0 0; }
.got { font: 700 20px/1.4 var(--sans, system-ui); margin: 10px 0 0; }
.got:empty, .note:empty { display: none; }
.layer { position: fixed; inset: 0; display: none; }
.layer.on { display: block; }
.layer svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.ring { fill: none; stroke: var(--sheet, #fff); stroke-width: 4; }
.ring.lost { stroke-dasharray: 6 6; opacity: 0.6; }
.pt { fill: var(--c2, #b8741a); stroke: var(--ink, #111); stroke-width: 2; }
.seg { stroke: var(--sheet, #fff); stroke-width: 4; }
.seg-under { stroke: var(--ink, #111); stroke-width: 8; opacity: 0.6; }
.len rect { fill: var(--sheet, #fff); stroke: var(--ink, #111); stroke-width: 1.5; }
.len text { font: 700 18px var(--sans, system-ui); fill: var(--ink, #111); text-anchor: middle; dominant-baseline: central; }
.top { position: absolute; top: max(12px, env(safe-area-inset-top)); left: 12px; right: 12px; background: var(--sheet, #fff);
       color: var(--ink, #111); padding: 8px 12px; border-radius: 4px; font: 700 18px/1.35 var(--sans, system-ui); }
.bottom { position: absolute; left: 12px; right: 12px; bottom: max(16px, env(safe-area-inset-bottom)); display: flex; gap: 8px; flex-wrap: wrap; }
`;

/** Metres as a person reads a tape: feet and inches, and the metres after. */
export function tape(m) {
  const inches = m / 0.0254, ft = Math.floor(inches / 12), inch = Math.round(inches - ft * 12);
  const imp = inch === 12 ? `${ft + 1} ft 0 in` : ft ? `${ft} ft ${inch} in` : `${inch} in`;
  return `${imp} (${m < 1 ? `${Math.round(m * 100)} cm` : `${m.toFixed(2)} m`})`;
}

function mul(m, v) {   // a column-major 4x4 times [x, y, z, 1]
  return [0, 1, 2, 3].map((r) => m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r]);
}

class TcMeasure extends HTMLElement {
  #session = null; #points = []; #stretches = []; #ring = null; #say = null; #offLang = null;
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${css}</style>
      <button type="button" class="go" hidden></button>
      <p class="got" role="status"></p>
      <p class="note"></p>
      <div class="layer">
        <svg aria-hidden="true"><g class="marks"></g><circle class="ring lost" r="22" cx="-99" cy="-99"/></svg>
        <p class="top" aria-live="polite"></p>
        <div class="bottom"><button type="button" class="drop"></button><button type="button" class="quiet undo"></button><button type="button" class="quiet done"></button></div>
      </div>`;
    this.$ = (s) => root.querySelector(s);
    this.$(".go").addEventListener("click", () => void this.start());
    this.$(".done").addEventListener("click", () => void this.#session?.end());
    this.$(".undo").addEventListener("click", () => { this.#points.pop(); this.#sum(); });
    this.$(".drop").addEventListener("click", () => this.#drop());
    // a tap on the overlay's own buttons is not also a tap on the world
    for (const b of this.shadowRoot.querySelectorAll(".bottom button")) b.addEventListener("beforexrselect", (e) => e.preventDefault());
  }
  get stretches() { return [...this.#stretches]; }

  /** every word on it, in the reader's language (again when the language changes) */
  #words() {
    for (const k of ["go", "drop", "undo", "done"]) this.$(`.${k}`).textContent = t(`kit.w.measure.${k}`);
    if (this.#say) this.#note(...this.#say);
    if (this.#points.length) this.#sum();
    else this.$(".top").textContent = t("kit.w.measure.start");
  }

  async connectedCallback() {
    this.#offLang = onLang(() => this.#words());
    this.#words();
    const xr = navigator.xr;
    let ok = false;
    try { ok = !!xr && await xr.isSessionSupported("immersive-ar"); } catch { ok = false; }
    if (ok) { this.$(".go").hidden = false; this.#note("ready"); }
    else this.#note(/iPhone|iPad/.test(navigator.userAgent) ? "noIphone" : "noXr");
    this.dataset.xr = ok ? "yes" : "no";
  }
  disconnectedCallback() { void this.#session?.end(); this.#offLang?.(); this.#offLang = null; }

  async start() {
    const layer = this.$(".layer");
    let s;
    try {
      s = await navigator.xr.requestSession("immersive-ar", { requiredFeatures: ["hit-test", "dom-overlay"], domOverlay: { root: layer } });
    } catch (e) { this.#note("failed", { why: e?.message ?? e }); return; }
    this.#session = s; this.#points = []; layer.classList.add("on");
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl", { xrCompatible: true, alpha: true });
    await gl.makeXRCompatible?.();
    s.updateRenderState({ baseLayer: new XRWebGLLayer(s, gl) });
    const space = await s.requestReferenceSpace("local");
    const source = await s.requestHitTestSource({ space: await s.requestReferenceSpace("viewer") });
    s.addEventListener("select", () => this.#drop());
    s.addEventListener("end", () => {
      source.cancel?.(); this.#session = null; layer.classList.remove("on"); this.#ring = null;
      this.dispatchEvent(new CustomEvent("measure", { detail: { stretches: this.stretches } }));
    });
    const frame = (t, f) => {
      if (!this.#session) return;
      s.requestAnimationFrame(frame);
      const base = s.renderState.baseLayer;
      gl.bindFramebuffer(gl.FRAMEBUFFER, base.framebuffer);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const pose = f.getViewerPose(space); if (!pose) return;
      const view = pose.views[0];
      const hit = f.getHitTestResults(source)[0];
      const p = hit?.getPose(space)?.transform.position;
      this.#ring = p ? [p.x, p.y, p.z] : null;
      this.#paint(view);
    };
    s.requestAnimationFrame(frame);
  }

  #drop() {
    if (!this.#ring) return;
    this.#points.push(this.#ring);
    navigator.vibrate?.(15);
    this.#sum();
  }
  #sum() {
    const st = [];
    for (let i = 1; i < this.#points.length; i++) { const a = this.#points[i - 1], b = this.#points[i]; st.push(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); }
    this.#stretches = st;
    const total = st.reduce((x, y) => x + y, 0);
    const words = st.length ? `${st.length === 1 ? tape(st[0]) : t("kit.w.measure.stretches", { n: st.length, total: tape(total), last: tape(st[st.length - 1]) })}.` : "";
    this.$(".got").textContent = words;
    this.$(".top").textContent = words || t(this.#points.length ? "kit.w.measure.other" : "kit.w.measure.first");
  }

  #paint(view) {
    const layer = this.$(".layer"), W = layer.clientWidth, H = layer.clientHeight;
    const P = view.projectionMatrix, V = view.transform.inverse.matrix;
    const at = (p) => { const c = mul(P, mul(V, p)); if (c[3] <= 0) return null; return [(c[0] / c[3] + 1) / 2 * W, (1 - c[1] / c[3]) / 2 * H]; };
    const ring = this.$(".ring");
    const r = this.#ring && at(this.#ring);
    if (r) { ring.setAttribute("cx", r[0]); ring.setAttribute("cy", r[1]); ring.classList.remove("lost"); }
    else { ring.setAttribute("cx", W / 2); ring.setAttribute("cy", H / 2); ring.classList.add("lost"); }
    const pts = this.#points.map(at);
    let svg = "";
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i]; if (!a || !b) continue;
      svg += `<line class="seg-under" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/><line class="seg" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`;
      const t = tape(this.#stretches[i - 1] ?? 0).split(" (")[0], w = t.length * 10 + 16, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      svg += `<g class="len"><rect x="${mx - w / 2}" y="${my - 15}" width="${w}" height="30" rx="5"/><text x="${mx}" y="${my}">${t}</text></g>`;
    }
    // the stretch still being laid, from the last point to the ring
    const last = pts[pts.length - 1];
    if (last && r) svg += `<line class="seg" stroke-dasharray="8 8" x1="${last[0]}" y1="${last[1]}" x2="${r[0]}" y2="${r[1]}"/>`;
    for (const p of pts) if (p) svg += `<circle class="pt" r="9" cx="${p[0]}" cy="${p[1]}"/>`;
    this.$(".marks").innerHTML = svg;
  }

  #note(k, vars) { this.#say = [k, vars]; this.$(".note").textContent = t(`kit.w.measure.${k}`, vars); }
}

if (!customElements.get("tc-measure")) customElements.define("tc-measure", TcMeasure);
