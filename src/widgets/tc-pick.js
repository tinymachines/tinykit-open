// <tc-pick>: choose files to add, by the button, by dropping them on it, or by pasting, and watch them go up. The
// picker only picks: it fires `pick` with the Files, and the app does what it likes with them (lib/files.ts saveFile
// keeps them in the person's files). Give it `items` to show how each is getting on. Plain JavaScript.
//   <tc-pick label="Add files" multiple accept="image/*,.pdf" camera></tc-pick>
//   el.addEventListener("pick", (e) => e.detail.files)            File[]
//   el.items = [{ name: "a.jpg", size: 1234, progress: 0.4 }]       progress 0..1, or state "done" / "failed" with a note
// `camera` adds a Take a photo button where the device has one. Large targets and plain words, as the kit's look asks.
import { t, onLang } from "../lib/copy.ts";

const css = `
:host { display: block; font-family: var(--sans, system-ui); color: var(--ink, #111); }
.zone { display: grid; justify-items: center; gap: 10px; padding: 22px 16px; border: 2px dashed var(--line, #ccd); border-radius: 8px;
        background: var(--sheet, #fff); text-align: center; transition: border-color .15s, background .15s; }
:host([over]) .zone { border-color: var(--c1, #2f55a4); border-style: solid; background: var(--tint, #e3e8f2); }
.row { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; }
button { min-height: 48px; padding: 10px 20px; border-radius: 4px; cursor: pointer; font: 600 17px var(--sans, system-ui);
         color: var(--sheet, #fff); background: var(--ink); border: 2px solid var(--ink); }
button.quiet { color: var(--ink, #111); background: transparent; }
button:focus-visible { outline: 3px solid var(--c3, #138a72); outline-offset: 2px; }
.hint { margin: 0; font-size: 15px; color: var(--mute, #5b6774); }
@media (hover: none) { .drop { display: none; } }
ul { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 8px; }
li { display: grid; grid-template-columns: 1fr auto; gap: 4px 12px; padding: 8px 12px; border: 1.5px solid var(--line, #ccd); border-radius: 6px; background: var(--sheet, #fff); }
.name { font-weight: 600; overflow-wrap: anywhere; }
.size, .note { font-size: 14px; color: var(--mute, #5b6774); }
.note { grid-column: 1 / -1; }
li[data-state=failed] { border-color: var(--alert, #b3261e); }
li[data-state=failed] .note { color: var(--alert, #b3261e); }
.bar { grid-column: 1 / -1; height: 8px; border-radius: 4px; background: var(--line, #ccd); overflow: hidden; }
.bar i { display: block; height: 100%; width: calc(var(--p, 0) * 100%); background: var(--c1, #2f55a4); border-radius: 4px; }
li[data-state=done] .bar i { background: var(--c3, #138a72); }
input { display: none; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
`;

const bytes = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(0)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

class TcPick extends HTMLElement {
  #items = [];
  #depth = 0;
  #offLang = null;
  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = `<style>${css}</style>
<div class="zone" part="zone">
  <div class="row">
    <button type="button" class="choose" part="button"></button>
    <button type="button" class="quiet camera" part="camera" hidden></button>
  </div>
  <p class="hint"><span class="drop"></span><slot name="hint"></slot></p>
</div>
<ul part="list"></ul>
<span class="sr" role="status"></span>
<input type="file" class="files"><input type="file" class="shot" accept="image/*" capture="environment">`;
    const $ = (s) => root.querySelector(s);
    this.$ = $;
    $(".choose").addEventListener("click", () => $(".files").click());
    $(".camera").addEventListener("click", () => $(".shot").click());
    for (const sel of [".files", ".shot"]) $(sel).addEventListener("change", (e) => { this.#give([...e.target.files]); e.target.value = ""; });
    const zone = $(".zone");
    zone.addEventListener("dragenter", (e) => { if (!this.#hasFiles(e)) return; e.preventDefault(); this.#depth++; this.setAttribute("over", ""); });
    zone.addEventListener("dragover", (e) => { if (this.#hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; } });
    zone.addEventListener("dragleave", () => { if (--this.#depth <= 0) { this.#depth = 0; this.removeAttribute("over"); } });
    zone.addEventListener("drop", (e) => {
      e.preventDefault(); this.#depth = 0; this.removeAttribute("over");
      this.#give([...(e.dataTransfer?.files ?? [])]);
    });
    this.addEventListener("paste", (e) => {
      const files = [...(e.clipboardData?.files ?? [])];
      if (files.length) { e.preventDefault(); this.#give(files); }
    });
  }
  static get observedAttributes() { return ["label", "accept", "multiple", "camera"]; }
  attributeChangedCallback() { this.#paint(); }
  connectedCallback() { this.#offLang = onLang(() => this.#paint()); this.#paint(); }
  disconnectedCallback() { this.#offLang?.(); this.#offLang = null; }

  get label() { return this.getAttribute("label") ?? t("kit.w.pick.choose"); }
  set label(v) { this.setAttribute("label", v); }
  get accept() { return this.getAttribute("accept") ?? ""; }
  set accept(v) { this.setAttribute("accept", v); }
  get multiple() { return this.hasAttribute("multiple"); }
  set multiple(v) { this.toggleAttribute("multiple", !!v); }
  get camera() { return this.hasAttribute("camera"); }
  set camera(v) { this.toggleAttribute("camera", !!v); }   // React 19 sets props as properties
  /** What to show under the picker: [{ name, size?, progress? (0..1), state? ("done" | "failed"), note? }]. */
  get items() { return this.#items; }
  set items(v) { this.#items = Array.isArray(v) ? v : []; this.#list(); }
  /** Open the device's file chooser, as the button does. */
  open() { this.$(".files").click(); }

  #hasFiles(e) { return [...(e.dataTransfer?.types ?? [])].includes("Files"); }
  #give(files) {
    if (!files.length) return;
    if (!this.multiple) files = files.slice(0, 1);
    this.$("[role=status]").textContent = files.length === 1 ? t("kit.w.pick.picked", { name: files[0].name }) : t("kit.w.pick.pickedMany", { n: files.length });
    navigator.vibrate?.(8);
    this.dispatchEvent(new CustomEvent("pick", { detail: { files }, bubbles: true, composed: true }));
  }
  #paint() {
    const input = this.$(".files");
    input.multiple = this.multiple;
    if (this.accept) input.accept = this.accept; else input.removeAttribute("accept");
    this.$(".choose").textContent = this.label;
    this.$(".camera").textContent = t("kit.w.pick.camera");
    this.$(".drop").textContent = t("kit.w.pick.drop");
    // a camera only where the device has one to offer (phones and tablets; a computer's file chooser has its own)
    this.$(".camera").hidden = !(this.camera && matchMedia("(hover: none) and (pointer: coarse)").matches);
  }
  #list() {
    this.$("ul").innerHTML = this.#items.map((it) => {
      const p = typeof it.progress === "number" ? Math.max(0, Math.min(1, it.progress)) : it.state === "done" ? 1 : null;
      const state = it.state ?? (p === null ? "" : "sending");
      return `<li data-state="${esc(state)}"><span class="name">${esc(it.name)}</span><span class="size">${typeof it.size === "number" ? bytes(it.size) : ""}</span>`
        + (p !== null ? `<span class="bar" role="progressbar" aria-label="${esc(it.name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(p * 100)}" style="--p:${p}"><i></i></span>` : "")
        + (it.note ? `<span class="note">${esc(it.note)}</span>` : "") + "</li>";
    }).join("");
  }
}

if (!customElements.get("tc-pick")) customElements.define("tc-pick", TcPick);
