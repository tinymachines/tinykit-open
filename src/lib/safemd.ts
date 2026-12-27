// Markdown a reader typed (components/MarkdownEditor's preview through Markdown's `safe`): marked with its HTML shown
// as text, a link only to an http, https or mailto address, one in this site or a #place (else its words alone), and
// a picture only from this site (else its alt words). holds it.
//
// A value from data that a page file's prose carries arrives with its marks as private characters (lib/valuemarks.ts,
// which says why). They are read here: in an address before the address is held to `goes` and
// `here`, and everywhere else once the HTML is finished. Markdown a reader typed has none, and is as it was.
import { Marked, type MarkedExtension, type Token, type Tokens } from "marked";
import { ownAddress } from "./addressrule";
import { t as kitWords } from "./copy";
import { mathExtension } from "./mdmath";
import { outsideAddress } from "./outsidehost";
import { inAddress, inPage } from "./valuemarks";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// An address a browser would take somewhere else than it reads (QA-4 of the app language): one with a backslash,
// which a browser reads as a slash, so "/\host/x" is "//host/x", another site's; or with a control character, which a
// browser drops, so "/<tab>/host" is too. Neither is an address a reader's Markdown may link to or draw from.
// eslint-disable-next-line no-control-regex -- the control characters are the point
const odd = (h: string) => /[\\\u0000-\u001f\u007f]/.test(h);
const goes = (h: string) => !odd(h) && (/^(https?:\/\/|mailto:)/i.test(h) || (h.startsWith("/") && !h.startsWith("//")) || h.startsWith("#"));
const here = (h: string) => !odd(h) && h.startsWith("/") && !h.startsWith("//");
/** A line break in a table's cell: a row of a Markdown table is one line, so `<br>` is the only way to write
 *  one, and it was shown as text. That one tag, with nothing in it, inside a cell, is a line break; all other HTML,
 *  and a <br> anywhere else, is text as before. */
const breaks = (tokens: Token[]): void => { for (const k of tokens) { if (k.type === "html" && /^<br\s*\/?>$/i.test(k.raw)) Object.assign(k, { type: "br" }); else if ("tokens" in k && k.tokens) breaks(k.tokens); } };
/** marked for Markdown a reader typed: HTML as text, links and pictures held to safe addresses */
export const SAFE: MarkedExtension = {
  gfm: true,
  walkTokens(t) { if (t.type === "table") for (const cell of [...(t as Tokens.Table).header, ...(t as Tokens.Table).rows.flat()]) breaks(cell.tokens); },
  renderer: {
    html(t) { return esc(t.text); },
    // (a link to another site tells it nothing of this page)
    link(t) { const inner = this.parser.parseInline(t.tokens), href = inAddress(t.href); return goes(href) ? `<a href="${esc(href)}"${/^https?:/i.test(href) ? ` rel="noopener noreferrer"` : ""}${t.title ? ` title="${esc(t.title)}"` : ""}>${inner}</a>` : inner; },
    image(t) { const src = inAddress(t.href); return here(src) ? `<img src="${esc(src)}" alt="${esc(t.text)}">` : esc(t.text); },
  },
  hooks: { postprocess: inPage },
};
/** marked for Markdown a reader typed: HTML as text, links and pictures held to safe addresses */
export const safeMarked = new Marked(SAFE);

/** marked for Markdown that comes from data (a page file's Markdown widget whose words are a value): as the
 *  safe one, and a link (written, bare, or by reference) only to a path of this site, or to an https address of
 *  exactly one of `hosts` (the outside rule); any other is its words. A picture only from this site, as before.
 *  `math`: its $TeX$ is found too (left it as typed). */
const fromData = new Map<string, Marked>();
export function dataMarked(hosts: readonly string[] = [], math = false): Marked {
  const key = `${math ? "math" : ""} ${hosts.join(" ")}`;
  let m = fromData.get(key);
  if (!m) {
    m = new Marked({ ...SAFE, renderer: { ...SAFE.renderer,
      link(t) {
        const inner = this.parser.parseInline(t.tokens), href = inAddress(t.href), mine = ownAddress(href);
        if (mine) return `<a href="${esc(mine)}">${inner}</a>`;
        const out = outsideAddress(href, hosts);
        return out ? `<a href="${esc(out.href)}" rel="noopener noreferrer" data-outside="${esc(out.host)}">${inner}<span aria-hidden="true"> \u2197</span><span class="sr-only"> (${esc(kitWords("kit.link.outside", { host: out.host }))})</span></a>` : inner;
      },
    } }, ...(math ? [mathExtension] : []));
    fromData.set(key, m);
  }
  return m;
}

