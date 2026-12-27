// Sharing: one panel (components/SharePanel.tsx) for every page, the app's and the kiosks'. This file
// is what it needs: what a link is called and which picture goes with it (lib/seo.ts, the same rules
// the server uses for link previews), the places a link can go, and a tiny store so any button, or the
// Menu's "Share this page", can open the one panel.
// The places are plain links to each service's own share page; nothing is fetched from them, and the
// reader's link goes nowhere until they press send there. Mastodon has no single address: the panel
// asks for the reader's server once and keeps it in this browser.
import { useSyncExternalStore } from "react";
import { describe } from "./seo";
import { app, key } from "../app";
import { servicesOf } from "../services";
import { hereHref } from "./vignette";
import { copyLater, type Copied } from "./copylater";
import { lang, t } from "./copy";

export interface ShareWhat { url: string; name: string; image: string;
  /** the picture is the app's own drawing for this address (its kiosks, its own cards): the panel keeps it */
  own?: boolean;
  /** opened because a copy was refused: the panel shows the link selected, to be copied by hand */
  select?: boolean }

/** What a link is called and its picture. */
export function whatIs(url: string, name?: string): ShareWhat {
  const u = new URL(url, location.origin);
  // pages outside the app that carry a picture of their own: the app says
  const own = u.origin === location.origin ? app().share?.(u) : null;
  if (own) return { url: u.href, name: name ?? own.name ?? document.title.replace(new RegExp(`\\s*[·|–-]\\s*${app().name}.*$`, "i"), ""), image: own.image, own: true };
  const h = describe(u.pathname, u.search);
  return { url: u.href, name: name ?? h.name, image: h.image, own: !!app().cards };
}

// ---------------------------------------------------------------- short links A page is shared by a short link on
// the kit's CDN, one for each way it goes out, so a click says how it was shared. The CDN makes them for anyone, for
// pages of apps on the kit only, and shows a link-preview crawler the page's own title, blurb and a large picture; a
// person it sends on to the page.
export const CHANNELS = ["link", "copy", "qr", "native", "messages", "email", "social"] as const;
export type Channel = (typeof CHANNELS)[number];
export interface Shared { links: Partial<Record<Channel, string>>; title: string; blurb: string; app: string; picture: string;
  /** the vignette the links are, when they are one; none for short links */
  vignette?: string }

/** Where this app's short links are made, or null when it shares by its own addresses (it says so, or its site is
 *  not a real one yet). */
export function shortener(): string | null {
  const said = app().shortener;
  if (said === false || false) return null;   // a private app asks the CDN nothing
  if (typeof said === "string") return said.replace(/\/$/, "");
  let host = "";
  try { host = new URL(app().site).hostname; } catch { return null; }
  return /(^|\.)(invalid|test|example|localhost)$/.test(host) ? null : servicesOf(app()).cdn;
}

/** The address the short link stands for: the page as it is on the app's own site, wherever this copy is running
 *  (a check or a preview on another host shares the real page). null for an address that is not the app's. */
export function sharedAddress(url: string): string | null {
  try {
    const u = new URL(url, location.origin), site = new URL(app().site);
    if (u.origin !== location.origin && u.origin !== site.origin) return null;
    return `${site.origin}${u.pathname}${u.search}`;
  } catch { return null; }
}

// A share is one vignette. The engine is sent the page's address (its path and query, as sharedAddress gives it) and
// the reader's language, nothing else, and answers with one link on the app's own domain, /vignette/<id>, and the
// same link for each channel with its tag. A refusal, or no answer, falls back to the short links above, and with
// none of those the caller shares the page's own address: Share is never worse than it was.
const VIGNETTE_LINK = /^https?:\/\/[^/?#]+\/vignette\/[a-z0-9]{6,16}(?:\/[a-z])?$/;

/** A vignette answer kept to the shape it may take: one id, each channel's link on this app's own site (or this copy's,
 *  under a check) under /vignette/<that id>. Null for anything else. */
export function vignetteAnswer(body: unknown, origins: string[]): Shared | null {
  const b = body as { id?: unknown; links?: unknown; title?: unknown; blurb?: unknown; app?: unknown; picture?: unknown } | null;
  if (!b || typeof b.id !== "string" || !/^[a-z0-9]{6,16}$/.test(b.id) || !b.links || typeof b.links !== "object") return null;
  const links = b.links as Record<string, unknown>;
  for (const c of CHANNELS) {
    const l = links[c];
    if (typeof l !== "string" || !VIGNETTE_LINK.test(l)) return null;
    const u = new URL(l);
    if (!origins.includes(u.origin) || u.pathname.split("/")[2] !== b.id) return null;
  }
  return { links: Object.fromEntries(CHANNELS.map((c) => [c, links[c] as string])), title: String(b.title ?? ""), blurb: String(b.blurb ?? ""), app: String(b.app ?? ""),
    picture: typeof b.picture === "string" && /^(https?:\/\/|\/)/.test(b.picture) ? b.picture : "", vignette: b.id };
}

const post = (url: string, body: unknown) =>
  fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(4000) })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null);

const asked = new Map<string, Promise<Shared | null>>();
const askKey = (url: string, lang: string): string | null => {
  const target = shortener() ? sharedAddress(url) : null;
  return target ? `${lang} ${target}` : null;
};
/** The links already asked for in this tab, without asking: the share panel opens on them, and asks only
 *  when a way out is first used. null when none have been asked for. */
export function askedLinks(url: string, lang: string): Promise<Shared | null> | null {
  const k = askKey(url, lang);
  return (k && asked.get(k)) || null;
}
/** The page's own card on the CDN, drawn for the address and kept nowhere (GET /api/v1/card): the picture a vignette
 *  of it would store, shown by the panel before any vignette is made. null with no shortener or an address not the
 *  app's. */
export function cardOf(url: string): string | null {
  const base = shortener(), target = base ? sharedAddress(url) : null;
  return base && target ? `${base}/api/v1/card?url=${encodeURIComponent(target)}` : null;
}
/** The links to a page, one a channel, in the reader's language: one vignette's, else short links. Asked once a page
 *  and language, then kept for the tab's life, so opening the panel again shares the same vignette. null when there
 *  are none to be had (no shortener, the CDN not answering, an address it will not take): the caller shares the
 *  page's own address. Never throws, never waits more than 8 s (4 s for each ask). */
export function shortLinks(url: string, lang: string): Promise<Shared | null> {
  const base = shortener(), target = base ? sharedAddress(url) : null, k = askKey(url, lang);
  if (!base || !target || !k) return Promise.resolve(null);
  let p = asked.get(k);
  if (!p) {
    let origins: string[] = [];
    try { origins = [...new Set([new URL(app().site).origin, location.origin])]; } catch { /* no site: no vignette */ }
    p = post(`${base}/api/v1/vignettes`, { url: target, lang })
      .then((v) => vignetteAnswer(v, origins))
      .then((v) => v ?? post(`${base}/api/v1/share`, { url: target, lang, channels: CHANNELS })
        .then((s: Shared | null) => (s && s.links && typeof s.links === "object" && Object.values(s.links).every((l) => typeof l === "string" && /^https?:\/\//.test(l)) ? s : null)))
      .catch(() => null);
    asked.set(k, p);
    void p.then((s) => { if (!s) asked.delete(k); });   // a miss is asked again next time
  }
  return p;
}

/** One tap on Share (the sharing engine's E2): copy the page's Copy link, with no panel in
 *  between. Call it straight from the tap (lib/copylater). The link is the vignette's once the engine has made it, else
 *  a short link, else the page's own address: never an id made up before the engine answers. Settles as copied, or not
 *  copied with the link to show (the caller opens the panel with it selected). */
export function copyShare(url: string): Promise<Copied> {
  const page = new URL(url, location.origin).href;
  return copyLater(shortLinks(page, lang()).then((s) => s?.links.copy ?? page), t("kit.share.making"));
}

/** Which channel a place in the panel is. */
export const channelOf = (place: string): Channel => (place === "sms" || place === "messages" ? "messages" : place === "email" ? "email" : "social");

export interface Place { id: string; label: string; href: (url: string, text: string) => string; newTab: boolean }
const enc = encodeURIComponent;
export const PLACES: Place[] = [
  { id: "sms", label: "Messages", newTab: false, href: (u, t) => `sms:?&body=${enc(`${t} ${u}`)}` },
  { id: "email", label: "Email", newTab: false, href: (u, t) => `mailto:?subject=${enc(t)}&body=${enc(`${t}\n\n${u}`)}` },
  { id: "whatsapp", label: "WhatsApp", newTab: true, href: (u, t) => `https://wa.me/?text=${enc(`${t} ${u}`)}` },
  { id: "telegram", label: "Telegram", newTab: true, href: (u, t) => `https://t.me/share/url?url=${enc(u)}&text=${enc(t)}` },
  { id: "x", label: "X", newTab: true, href: (u, t) => `https://x.com/intent/post?text=${enc(t)}&url=${enc(u)}` },
  { id: "facebook", label: "Facebook", newTab: true, href: (u) => `https://www.facebook.com/sharer/sharer.php?u=${enc(u)}` },
  { id: "bluesky", label: "Bluesky", newTab: true, href: (u, t) => `https://bsky.app/intent/compose?text=${enc(`${t} ${u}`)}` },
  { id: "mastodon", label: "Mastodon", newTab: true, href: (u, t) => `https://${mastodonServer()}/share?text=${enc(`${t} ${u}`)}` },
  { id: "threads", label: "Threads", newTab: true, href: (u, t) => `https://www.threads.net/intent/post?text=${enc(`${t} ${u}`)}` },
  { id: "reddit", label: "Reddit", newTab: true, href: (u, t) => `https://www.reddit.com/submit?url=${enc(u)}&title=${enc(t)}` },
  { id: "linkedin", label: "LinkedIn", newTab: true, href: (u) => `https://www.linkedin.com/sharing/share-offsite/?url=${enc(u)}` },
];

// ---------------------------------------------------------------- the picture as a card
export const CARD = { w: 1200, h: 630 };
/** Where a picture of w by h goes on the 1200 by 630 card: a picture already near the card's shape fills it; any other
 *  (a square logo, a wordmark) is fitted inside, centred, at most 60% of the card's height and 80% of its width. */
export function cardLayout(w: number, h: number): { x: number; y: number; w: number; h: number; fill: boolean } {
  if (!(w > 0 && h > 0)) return cardLayout(1, 1);   // no size of its own (an SVG with only a viewBox): a square mark
  if (Math.abs(w / h / (CARD.w / CARD.h) - 1) <= 0.05) return { x: 0, y: 0, w: CARD.w, h: CARD.h, fill: true };
  const k = Math.min((CARD.h * 0.6) / h, (CARD.w * 0.8) / w);
  const dw = Math.round(w * k), dh = Math.round(h * k);
  return { x: Math.round((CARD.w - dw) / 2), y: Math.round((CARD.h - dh) / 2), w: dw, h: dh, fill: false };
}

/** Any picture (PNG, JPEG, SVG) as a 1200 by 630 PNG, so the phone's Share menu, Copy picture and Save picture all
 *  hand over what the panel shows, under its own type. A picture that is not the card's shape sits on `bg`. A PNG
 *  that is already 1200 by 630 is given back as it is. Null when the browser cannot draw it. */
export async function asCardPng(pic: Blob, bg: string): Promise<Blob | null> {
  const url = URL.createObjectURL(pic);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    const w = img.naturalWidth || CARD.w, h = img.naturalHeight || CARD.h;
    if (pic.type === "image/png" && w === CARD.w && h === CARD.h) return pic;
    const c = document.createElement("canvas"); c.width = CARD.w; c.height = CARD.h;
    const g = c.getContext("2d"); if (!g) return null;
    const at = cardLayout(w, h);
    if (!at.fill) { g.fillStyle = bg; g.fillRect(0, 0, CARD.w, CARD.h); }
    g.drawImage(img, at.x, at.y, at.w, at.h);
    return await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
  } catch { return null; } finally { URL.revokeObjectURL(url); }
}

// ---------------------------------------------------------------- the reader's Mastodon server
const MASTO_KEY = () => key("mastodon");
/** A bare host name: letters, digits, dots and dashes, at least one dot. Anything else is refused. */
export function cleanServer(s: string): string | null {
  // "https://mastodon.social/@me", "@me@mastodon.social" and "mastodon.social" all mean mastodon.social
  const h = s.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^.*@/, "");
  return /^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(h) ? h : null;
}
export function mastodonServer(): string | null {
  try { return cleanServer(localStorage.getItem(MASTO_KEY()) ?? ""); } catch { return null; }
}
export function setMastodonServer(h: string) { try { localStorage.setItem(MASTO_KEY(), h); } catch { /* private window: asked again next time */ } }

// ---------------------------------------------------------------- open the one panel from anywhere
let open: ShareWhat | null = null;
const subs = new Set<() => void>();
// the page as it is, a vignette link's page as the link means it (lib/vignette.ts): a link to the page, not to the link
export function openShare(url = hereHref(), name?: string, opts: { select?: boolean } = {}) { open = { ...whatIs(url, name), ...(opts.select ? { select: true } : {}) }; subs.forEach((f) => f()); }
export function closeShare() { open = null; subs.forEach((f) => f()); }
export function useShare(): ShareWhat | null {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => open, () => open);
}

/** Share files the page made: the phone's own Share
 *  sheet with the files where the browser can share files (iPhone, Android: Photos is one of its places), else each
 *  file downloaded. Call it from a press. Says what happened: "shared", "cancelled" (the reader closed the sheet) or
 *  "saved" (downloaded instead). */
export async function shareFiles(files: File[], title?: string): Promise<"shared" | "cancelled" | "saved"> {
  if (files.length && navigator.canShare?.({ files })) {
    try { await navigator.share({ files, title }); return "shared"; }
    catch (e) { if ((e as Error).name === "AbortError") return "cancelled"; }
  }
  const { download } = await import("./download");
  for (const f of files) download(f, f.name, f.type);
  return "saved";
}
