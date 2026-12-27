// <tc-ticker>: a line of short items that scrolls across, like a news crawl. It stops while a pointer
// or keyboard focus is on it and has its own Pause button, since moving text must be stoppable. With
// reduced motion asked for it never scrolls: one item at a time, with Back and Next. Plain JavaScript.
//   <tc-ticker label="Latest"><a href="/dex/tor">170 tornadoes so far</a><span>…</span></tc-ticker>
//   speed="60" is pixels a second.
// No-label drops the label block (the label, or "Latest", stays the ticker's accessible name); the label and the
// buttons are parts (label, button, pause, back, next) and take their size from custom properties, each held to a
// floor for touch and reading. Unset, every one is what it was:
//   --tc-ticker-height        48px  (floor 24px)  the line's least height, so the buttons' too
//   --tc-ticker-label-size    14px  (floor 11px)  --tc-ticker-label-pad 14px (floor 6px)
//   --tc-ticker-label-bg var(--c2, #e0a800) --tc-ticker-label-ink
//   --tc-ticker-button-size   15px  (floor 12px)  --tc-ticker-button-weight 700
//   --tc-ticker-button-min    48px  (floor 24px)  --tc-ticker-button-pad 12px (floor 4px)
//   <tc-ticker label="Build" no-label style="--tc-ticker-height: 28px; --tc-ticker-button-size: 13px">…</tc-ticker>
// An item may be a kind chip (components/KindBadge with chip: a glyph in the kind's colour, a time, a ring for how
// severe), drawn here as on the page.
import { t, onLang } from "../lib/copy.ts";

const css = `
:host { display: flex; align-items: stretch; gap: 0; border-radius: 6px; overflow: hidden; background: var(--ink, #111); color: var(--sheet, #fff);
        font: 600 17px/1.3 var(--sans, system-ui); min-height: max(24px, var(--tc-ticker-height, 48px)); }
.tag { flex: none; display: flex; align-items: center; padding: 0 max(6px, var(--tc-ticker-label-pad, 14px));
       background: var(--tc-ticker-label-bg, var(--c2, #e0a800)); color: var(--tc-ticker-label-ink, #111);
       font: 800 max(11px, var(--tc-ticker-label-size, 14px)) var(--sans, system-ui); letter-spacing: .06em; text-transform: uppercase; }
:host([no-label]) .tag { display: none; }
.view { flex: 1; min-width: 0; overflow: hidden; display: flex; align-items: center; }
.track { display: flex; gap: 48px; padding-left: 16px; white-space: nowrap; will-change: transform; }
.track > * { color: inherit; }
.track a { text-decoration: underline; text-underline-offset: 3px; }
.track a:focus-visible { outline: 3px solid var(--c3, #e0a800); outline-offset: 2px; }
button { flex: none; min-width: max(24px, var(--tc-ticker-button-min, 48px)); border: 0; border-left: 1px solid color-mix(in srgb, currentColor 30%, transparent); background: none; color: inherit; cursor: pointer;
         font: var(--tc-ticker-button-weight, 700) max(12px, var(--tc-ticker-button-size, 15px)) var(--sans, system-ui); padding: 0 max(4px, var(--tc-ticker-button-pad, 12px)); }
button:focus-visible { outline: 3px solid var(--c3, #e0a800); outline-offset: -3px; }
button[aria-pressed="true"] { background: color-mix(in srgb, currentColor 16%, transparent); }   /* Paused shows */
button[hidden] { display: none; }
:host([still]) .track { white-space: normal; padding: 8px 16px; }
/* A kind chip (components/KindBadge chip) drawn here as on the page, on its own ground, since the items are copied
   into this shadow root where the page's CSS cannot reach; --kind-<id> comes through from the page's theme */
.track .kind-badge { display: inline-flex; align-items: center; gap: 6px; color: var(--ink, #111); font: 600 15px/1.3 var(--sans, system-ui); vertical-align: middle; }
.track .kind-chip { padding: 3px 12px 3px 4px; background: var(--sheet, #fff); border: 1px solid var(--line, #ccc); border-radius: 999px; }
.track .kind-badge .glyph { flex: none; display: inline-grid; place-items: center; width: 1.6em; height: 1.6em; border-radius: 50%; color: var(--k); line-height: 1; }
.track .kind-badge[data-sev="1"] .glyph { box-shadow: inset 0 0 0 1.5px var(--k); }
.track .kind-badge[data-sev="2"] .glyph { box-shadow: inset 0 0 0 3px var(--k); }
.track .kind-badge[data-sev="3"] .glyph { box-shadow: inset 0 0 0 3px var(--k), 0 0 0 2px var(--sheet, #fff), 0 0 0 4px var(--k); }
.track .kind-badge time { font-variant-numeric: tabular-nums; color: var(--ink2, #333); }
.track .kit-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
`;

class TcTicker extends HTMLElement {
  #x = 0; #raf = 0; #last = 0; #paused = false; #hover = false; #i = 0; #still = false; #offLang = null;
  constructor() {
    super();
    this.attachShadow({ mode: "open" }).innerHTML = `<style>${css}</style><span class="tag" part="label"></span>
      <div class="view"><div class="track" part="track"></div></div>
      <button type="button" class="back" part="button back" hidden>‹</button>
      <button type="button" class="next" part="button next" hidden>›</button>
      <button type="button" class="pause" part="button pause"></button>`;
    const root = this.shadowRoot;
    root.querySelector(".pause").addEventListener("click", () => this.#setPaused(!this.#paused));
    root.querySelector(".back").addEventListener("click", () => this.#show(this.#i - 1));
    root.querySelector(".next").addEventListener("click", () => this.#show(this.#i + 1));
    const view = root.querySelector(".view");
    view.addEventListener("pointerenter", () => { this.#hover = true; });
    view.addEventListener("pointerleave", () => { this.#hover = false; });
    view.addEventListener("focusin", () => { this.#hover = true; });
    view.addEventListener("focusout", () => { this.#hover = false; });
    this.mo = new MutationObserver(() => this.#build());
  }
  connectedCallback() {
    this.setAttribute("role", "region");
    this.#words();
    this.#offLang = onLang(() => this.#words());
    this.mo.observe(this, { childList: true, subtree: true, characterData: true });
    this.#build();
  }
  disconnectedCallback() { cancelAnimationFrame(this.#raf); this.mo.disconnect(); this.#offLang?.(); this.#offLang = null; }
  /** every word on it, in the reader's language (again when the language changes); a label given is the page's */
  #words() {
    const root = this.shadowRoot, given = this.getAttribute("label");
    // with no label shown, an empty one still leaves the ticker a name
    const label = given == null || (given.trim() === "" && this.hasAttribute("no-label")) ? t("kit.w.ticker.latest") : given;
    root.querySelector(".tag").textContent = label;
    this.setAttribute("aria-label", label);
    root.querySelector(".back").setAttribute("aria-label", t("kit.w.ticker.back"));
    root.querySelector(".next").setAttribute("aria-label", t("kit.w.ticker.next"));
    root.querySelector(".pause").textContent = t(this.#paused ? "kit.w.ticker.play" : "kit.w.ticker.pause");
  }

  #items() { return [...this.children]; }
  #build() {
    cancelAnimationFrame(this.#raf);
    const root = this.shadowRoot, track = root.querySelector(".track");
    this.#still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.toggleAttribute("still", this.#still);
    root.querySelector(".pause").hidden = this.#still;
    root.querySelector(".back").hidden = root.querySelector(".next").hidden = !this.#still;
    if (this.#still) return this.#show(this.#i);
    // the items twice, so the crawl wraps with no gap; the second copy is hidden from screen readers
    const one = this.#items().map((n) => n.cloneNode(true));
    const two = this.#items().map((n) => { const c = n.cloneNode(true); c.setAttribute("aria-hidden", "true"); c.setAttribute("tabindex", "-1"); return c; });
    track.replaceChildren(...one, ...two);
    this.#last = performance.now();
    const step = (now) => {
      const dt = Math.min(100, now - this.#last); this.#last = now;
      if (!this.#paused && !this.#hover) {
        const half = track.scrollWidth / 2;
        this.#x = half ? (this.#x + (dt / 1000) * Number(this.getAttribute("speed") ?? 60)) % half : 0;
        track.style.transform = `translateX(${-this.#x}px)`;
      }
      this.#raf = requestAnimationFrame(step);
    };
    this.#raf = requestAnimationFrame(step);
  }
  #show(i) {
    const items = this.#items();
    if (!items.length) return;
    this.#i = (i + items.length) % items.length;
    this.shadowRoot.querySelector(".track").replaceChildren(items[this.#i].cloneNode(true));
  }
  #setPaused(p) {
    this.#paused = p;
    const b = this.shadowRoot.querySelector(".pause");
    b.textContent = t(p ? "kit.w.ticker.play" : "kit.w.ticker.pause");
    b.setAttribute("aria-pressed", p);
  }
}
if (!customElements.get("tc-ticker")) customElements.define("tc-ticker", TcTicker);
