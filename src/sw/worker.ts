/// <reference lib="webworker" /> The service worker, written by hand (before this, workbox generated one). An app's
// own sw.ts is three lines: import startWorker, and call it with the file list the build injects (vite-plugin-pwa,
// strategy injectManifest) and the app's choices. Nothing else is imported.
//
// What it does, and nothing more:
//  - Keeps the app offline: every built file in one cache, keyed by revision, so an update fetches
//    only what changed. A page navigation gets the cached shell (index.html).
// - Never touches a ranged request. An app's DuckDB range-reads parquet; a worker answering from
//    cache returns a whole-file 200 and the engine refuses it (found).
//  - Keeps an app's small data files stale-while-revalidate when it names them (refresh), and
//    refreshes them in the background when the browser allows (periodic sync, installed Chrome only).
//  - Waits to take over until the page says so (the update bar's Reload), so a reader is never
//    switched to new code mid-read.
import { routeOf } from "./route";

declare const self: ServiceWorkerGlobalScope;

interface PeriodicSyncEvent extends ExtendableEvent { tag: string }

export interface WorkerOptions {
  /** the files to keep offline: self.__WB_MANIFEST, filled in by the build */
  manifest: { url: string; revision: string | null }[];
  /** the app's storage prefix (defineApp: prefix): the shell cache is <prefix>-shell */
  prefix: string;
  /** navigations the shell must never answer: the API, pages served by something else */
  pass: RegExp;
  /** a build with this set takes over at once instead of waiting for the update bar's Reload */
  force?: boolean;
  /** small data files to keep stale-while-revalidate and refresh in the background (defineApp: refresh) */
  refresh?: { tag: string; cache: string; max?: number; match: (url: URL) => boolean };
  /** the path the phone's Share menu posts to (manifest share_target); default /share */
  sharePath?: string;
  /** Web Push: each push is shown as a notification. The server sends JSON {title, body, url, tag}; `title` here is
   *  the fallback (the prefix when absent). iOS requires every push to show one, so this never stays silent. A tap
   * opens the push's url (the notificationclick below). An app's, moved into the kit; always on since
   * when the account service took up push for every app. */
  push?: { title: string; icon?: string; badge?: string };
}

export function startWorker(o: WorkerOptions) {
const ENTRIES = o.manifest;
const FORCE = !!o.force;
const SHELL = `${o.prefix}-shell`;
const DATA = o.refresh?.cache ?? "";
const DATA_MAX = o.refresh?.max ?? 200;
const PASS = o.pass;
const SHARE = o.sharePath ?? "/share";
const SHARED = `${o.prefix}-shared-files`;
// the fleet (fleet.json and its marks, written into the build by kit check and kit deploy after the file list is
// made): kept stale-while-revalidate, so the app pad, the header's and the full-screen one, opens offline
const FLEET = `${o.prefix}-fleet`;

const abs = (u: string) => new URL(u, self.location.origin).href;
// A hashed file's name is its revision; any other file carries its revision in the cache key.
const WANT = new Map(ENTRIES.map((e) => [abs(e.url), e.revision ? abs(`${e.url}?__rev=${e.revision}`) : abs(e.url)]));
const SHELL_KEY = WANT.get(abs("index.html"));

// This build's version: a short hash of the file list, shown on /app.
let h = 5381;
for (const k of WANT.values()) for (let i = 0; i < k.length; i++) h = ((h << 5) + h + k.charCodeAt(i)) | 0;
const VERSION = (h >>> 0).toString(36);

async function each<T>(items: T[], width: number, fn: (t: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: width }, async () => { while (i < items.length) await fn(items[i++]); }));
}

self.addEventListener("install", (ev) => ev.waitUntil((async () => {
  const cache = await caches.open(SHELL);
  const have = new Set((await cache.keys()).map((r) => r.url));
  const todo = [...WANT].filter(([, key]) => !have.has(key));
  await each(todo, 6, async ([url, key]) => {
    const res = await fetch(url, { cache: "reload" });
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    await cache.put(key, res);
  });
  // Coming from the old workbox worker, whose pages cannot send the Reload message, or a forced
  // deploy: take over now.
  if (FORCE || (await caches.keys()).some((n) => n.startsWith("workbox-precache"))) await self.skipWaiting();
})()));

self.addEventListener("activate", (ev) => ev.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith("workbox-")) await caches.delete(n);
  const cache = await caches.open(SHELL);
  const keep = new Set(WANT.values());
  for (const r of await cache.keys()) if (!keep.has(r.url)) await cache.delete(r);
  await self.clients.claim();
})()));

self.addEventListener("fetch", (ev) => {
  const req = ev.request;
  const url = new URL(req.url);
  // which way it goes is route.ts's, so a test can hold it; a vignette link always gets the shell
  const way = routeOf({ method: req.method, mode: req.mode, url, range: req.headers.has("range") },
    { origin: self.location.origin, pass: PASS, sharePath: SHARE, built: (h) => WANT.has(h), refresh: o.refresh?.match });
  if (way === "share") ev.respondWith(receiveShare(req));
  else if (way === "shell") ev.respondWith(fromShell(SHELL_KEY, req));
  else if (way === "file") ev.respondWith(fromShell(WANT.get(url.href.split("#")[0])!, req));
  else if (way === "fleet") ev.respondWith(fleet(req, ev));
  else if (way === "data") ev.respondWith(data(req, ev));
});

// The phone's Share menu, with files (manifest share_target, POST multipart): the files go in a
// cache of their own for the app's file viewer, the words go on to the share page's inbox in the
// address, as a GET share would. Up to 20 files, each under 100 MB.
async function receiveShare(req: Request): Promise<Response> {
  const q = new URLSearchParams();
  try {
    const form = await req.formData();
    const cache = await caches.open(SHARED), at = new Date().toISOString();
    let n = 0;
    for (const f of form.getAll("files")) {
      if (!(f instanceof File) || f.size > 100e6 || n >= 20) continue;
      await cache.put(`/shared-files/${Date.now()}-${n}/${encodeURIComponent(f.name)}`, new Response(f, { headers: {
        "content-type": f.type || "application/octet-stream", "content-length": String(f.size), "x-name": encodeURIComponent(f.name), "x-at": at } }));
      n++;
    }
    for (const k of ["title", "text", "url"]) { const v = form.get(k); if (typeof v === "string" && v) q.set(k, v); }
    if (n) q.set("files", String(n));
  } catch { q.set("text", "The share could not be read."); }
  return Response.redirect(new URL(`${SHARE}?${q}`, self.location.origin).href, 303);
}

// the fleet: the cached copy at once, the network's in the background; the network's when there is no copy yet (a
// page that asks with `cache: "reload"`, the full-screen pad's live list, gets the network's answer, and the kept
// copy only when the network gives none)
async function fleet(req: Request, ev: FetchEvent): Promise<Response> {
  const cache = await caches.open(FLEET);
  const hit = await cache.match(req, { ignoreSearch: true });
  const net = fetch(req).then(async (res) => { if (res.ok) await cache.put(req, res.clone()); return res; });
  if (!hit) return net;
  if (req.cache === "reload") return net.then((res) => (res.ok ? res : hit), () => hit);
  ev.waitUntil(net.catch(() => undefined));
  return hit;
}

async function fromShell(key: string | undefined, req: Request): Promise<Response> {
  const hit = key ? await caches.match(key, { cacheName: SHELL }) : undefined;
  return hit ?? fetch(req);
}

async function data(req: Request, ev: FetchEvent): Promise<Response> {
  const cache = await caches.open(DATA);
  const hit = await cache.match(req);
  const net = fetch(req).then(async (res) => {
    if (res.ok) { await cache.put(req, res.clone()); await trim(cache); }
    return res;
  });
  if (!hit) return net;
  ev.waitUntil(net.catch(() => undefined));
  return hit;
}

async function trim(cache: Cache) {
  const keys = await cache.keys();
  for (const r of keys.slice(0, Math.max(0, keys.length - DATA_MAX))) await cache.delete(r);
}

/** Re-fetch every data file this device has kept, so an installed app opens on this morning's. */
async function refresh(): Promise<number> {
  if (!DATA) return 0;
  const cache = await caches.open(DATA);
  let n = 0;
  for (const r of await cache.keys()) {
    try { const res = await fetch(r.url, { mode: "cors", cache: "no-cache" }); if (res.ok) { await cache.put(r, res); n++; } }
    catch { /* offline: keep what we have */ }
  }
  return n;
}

self.addEventListener("periodicsync", ((ev: PeriodicSyncEvent) => {
  if (o.refresh && ev.tag === o.refresh.tag) ev.waitUntil(refresh());
}) as EventListener);

self.addEventListener("message", (ev) => {
  const type = (ev.data as { type?: string } | null)?.type;
  if (type === "SKIP_WAITING") void self.skipWaiting();
  else if (type === "VERSION") ev.ports[0]?.postMessage({ version: VERSION, files: WANT.size });
  else if (type === "REFRESH") ev.waitUntil(refresh().then((n) => ev.ports[0]?.postMessage({ refreshed: n })));
});

// A push from the account service or the app's own server.
{
  const P = o.push ?? { title: o.prefix };
  self.addEventListener("push", (ev) => {
    let d: { title?: string; body?: string; url?: string; tag?: string } = {};
    try { d = ev.data ? ev.data.json() : {}; } catch { d = { body: ev.data ? ev.data.text() : "" }; }
    ev.waitUntil(self.registration.showNotification(d.title || P.title, {
      body: d.body || "", tag: d.tag, data: { url: d.url || "/" },
      icon: P.icon ?? "/pwa-192x192.png", badge: P.badge ?? P.icon ?? "/pwa-192x192.png",
    }));
  });
}

// An alert from the sensors page (lib/alerts.ts shows it with registration.showNotification):
// a tap brings the app forward on the page the alert names.
self.addEventListener("notificationclick", (ev) => {
  ev.notification.close();
  const url = (ev.notification.data as { url?: string } | null)?.url ?? "/";
  ev.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const win = wins.find((c) => new URL(c.url).origin === self.location.origin);
    if (!win) { await self.clients.openWindow(url); return; }
    await win.focus();
    if (new URL(win.url).pathname !== url) await win.navigate(url).catch(() => undefined);
  })());
});
}
