// A kit app shown inside another: opened with ?frame=none, it
// drops its own header and footer for as long as it lives in that frame (the choice is kept in this tab's
// sessionStorage, so a link inside it keeps the frame off), marks <html data-embedded>, and tells the page around it
// how tall it is ({ t: "tc-h", h } by postMessage, on every change), so the host can size the frame to its content.
// (from world's rooms: each was a whole app with its own header, footer and Menu inside the window.)
import { key } from "../app";

let on: boolean | null = null;

export function embedded(): boolean {
  if (on !== null) return on;
  if (typeof window === "undefined") return (on = false);
  const k = key("embedded");
  let asked = new URLSearchParams(location.search).get("frame") === "none";
  try { if (asked) sessionStorage.setItem(k, "1"); else asked = sessionStorage.getItem(k) === "1"; } catch { /* no storage: the address alone */ }
  on = asked && window.parent !== window;
  if (on) {
    document.documentElement.dataset.embedded = "";
    const tell = () => window.parent.postMessage({ t: "tc-h", h: Math.ceil(document.documentElement.scrollHeight) }, "*");
    new ResizeObserver(tell).observe(document.documentElement);
    tell();
  }
  return on;
}

/** an address with ?frame=none added, for a frame that shows a kit app inside another */
export function embedUrl(src: string): string {
  const u = new URL(src, location.href);
  u.searchParams.set("frame", "none");
  return u.origin === location.origin ? u.pathname + u.search + u.hash : u.toString();
}
