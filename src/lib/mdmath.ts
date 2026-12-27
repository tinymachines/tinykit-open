// Mathematics in Markdown: $inline$ and $$display$$ (and a ```math block) found by marked and set as placeholders
// holding the TeX, which components/Markdown typesets once Temml (the kit's own dependency) has loaded: MathML the
// browser lays out in the kit's IBM Plex Math. A dollar amount is never mathematics: an inline $ must have no space
// after it, its closing $ no space before it and no digit after it ("$5 and $10" stays text), and \$ is a dollar
// sign. A formula that does not parse is shown as its TeX, marked as not understood.
import type { MarkedExtension, Tokens } from "marked";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const place = (tex: string, display: boolean) =>
  display ? `<div class="math display" data-tex="${esc(tex)}"><code>${esc(tex)}</code></div>\n` : `<span class="math" data-tex="${esc(tex)}"><code>${esc(tex)}</code></span>`;

export const INLINE = /^\$(?![\s$])((?:\\.|[^$\\\n])+?)(?<![\s\\])\$(?!\d)/;
export const BLOCK = /^\$\$\s*([\s\S]+?)\s*\$\$[ \t]*(?:\n+|$)/;

export const mathExtension: MarkedExtension = {
  extensions: [
    {
      name: "mathBlock", level: "block",
      start(src: string) { const i = src.indexOf("$$"); return i < 0 ? undefined : i; },
      tokenizer(src: string) { const m = BLOCK.exec(src); return m ? { type: "mathBlock", raw: m[0], tex: m[1]!.trim() } : undefined; },
      renderer(t: Tokens.Generic) { return place(String(t.tex), true); },
    },
    {
      name: "mathInline", level: "inline",
      start(src: string) { const i = src.search(/\$(?![\s$])/); return i < 0 ? undefined : i; },
      tokenizer(src: string) { const m = INLINE.exec(src); return m ? { type: "mathInline", raw: m[0], tex: m[1]! } : undefined; },
      renderer(t: Tokens.Generic) { return place(String(t.tex), false); },
    },
  ],
  renderer: {
    // ```math is a display formula too
    code(t: Tokens.Code) { return t.lang === "math" ? place(t.text, true) : false; },
  },
};

/** Typeset every placeholder under `el` with Temml, loaded the first time a page has one; one that does not parse keeps
 *  its TeX, marked (class "math-error", its reason as the title). */
export async function typeset(el: HTMLElement): Promise<number> {
  const places = [...el.querySelectorAll<HTMLElement>(".math[data-tex]:not([data-set])")];
  if (!places.length) return 0;
  const temml = (await import("temml")).default;
  for (const p of places) {
    const tex = p.dataset.tex ?? "";
    try {
      p.innerHTML = temml.renderToString(tex, { displayMode: p.classList.contains("display"), throwOnError: true, trust: false, annotate: true });
      p.dataset.set = "1";
    } catch (e) {
      p.classList.add("math-error");
      p.title = e instanceof Error ? e.message : String(e);
      p.dataset.set = "0";
    }
  }
  return places.length;
}
