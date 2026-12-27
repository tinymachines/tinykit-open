// The app's side of src/lib/seo.ts: keep the tab's title, description, canonical and robots current as
// the reader moves, so the page a search engine renders says what the server's head said.
import type { Head } from "./seo";
import { app } from "../app";
import { lang, onLang, tc } from "./copy";

function meta(sel: string, make: () => HTMLElement, set: (e: HTMLElement) => void) {
  let e = document.head.querySelector<HTMLElement>(sel);
  if (!e) { e = make(); document.head.appendChild(e); }
  set(e);
}

/** Set the tab's title, the description, canonical and robots for the address on screen. */
let last: Head | null = null;
/** Set the tab's title, the description, canonical and robots for the address on screen. A page of the config's is
 * said in the reader's language where its container has the words (lib/configWords' keys app.pages.*), and
 *  said again when the language changes. */
export function applyHead(head: Head) {
  last = head;
  let h = head;
  if (lang() !== "en") {
    let path = "/"; try { path = new URL(h.canonical).pathname; } catch { /* keep "/" */ }
    path = path.length > 1 ? path.replace(/\/+$/, "") : "/";
    const page = app().pages.find((p) => p.path === path);
    if (page && h.name === page.title) {
      const name = tc(`app.pages.${path}.title`, page.title);
      h = { ...h, name, title: h.title.replace(page.title, name), description: page.description ? tc(`app.pages.${path}.description`, page.description) : h.description };
    }
  }
  document.title = h.title;
  meta('meta[name="description"]', () => Object.assign(document.createElement("meta"), { name: "description" }), (e) => e.setAttribute("content", h.description));
  meta('link[rel="canonical"]', () => Object.assign(document.createElement("link"), { rel: "canonical" }), (e) => e.setAttribute("href", h.canonical));
  meta('meta[name="robots"]', () => Object.assign(document.createElement("meta"), { name: "robots" }), (e) => e.setAttribute("content", h.index ? "index, follow, max-image-preview:large" : "noindex, follow"));
}


onLang(() => { if (last && typeof document === "object") applyHead(last); });
