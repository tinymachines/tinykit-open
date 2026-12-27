// The app's side of the service worker (src/sw.ts): register it, notice when a new version has
// downloaded, and let the reader choose when to switch (the update bar). Also the small installed-app
// extras: keep storage from being cleared, refresh the app's data cache in the background, the icon badge.
// A plain store read with useSyncExternalStore; no library.
import { useSyncExternalStore } from "react";
import { app } from "../app";

export interface PwaState {
  reg: ServiceWorkerRegistration | null;
  /** a new version, downloaded and waiting for the reader's Reload */
  waiting: ServiceWorker | null;
  checking: boolean;
}

let state: PwaState = { reg: null, waiting: null, checking: false };
const subs = new Set<() => void>();
const set = (p: Partial<PwaState>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };

export function usePwa(): PwaState {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state, () => state);
}

export const standalone = () =>
  matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

function watch(reg: ServiceWorkerRegistration) {
  if (reg.waiting && navigator.serviceWorker.controller) set({ waiting: reg.waiting });
  reg.addEventListener("updatefound", () => {
    const w = reg.installing;
    w?.addEventListener("statechange", () => {
      if (w.state === "installed" && navigator.serviceWorker.controller) set({ waiting: w });
    });
  });
}

export function registerSW() {
  if (!("serviceWorker" in navigator) || import.meta.env.DEV) return;
  // Reload once the new worker takes over, but not on the very first install (nothing to replace).
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    set({ waiting: null });   // whatever was waiting is in charge now: the bar has nothing left to offer
    if (hadController && !reloading) { reloading = true; location.reload(); }
  });
  const register = async () => {
    try {
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      set({ reg });
      watch(reg);
      // Look for a new version when the app comes back to the front, and hourly while it is open.
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") void reg.update().catch(() => {}); });
      setInterval(() => void reg.update().catch(() => {}), 60 * 60 * 1000);
      if (standalone()) {
        void navigator.storage?.persist?.();
        if (app().refresh) void registerRefresh(reg);
      }
    } catch { /* no worker: the app still runs, online only */ }
  };
  // An app mounted after the page's load event (by the spark's hand-off) registers at once; before it, on the load
  // event as ever, so the worker never competes with the page's first load
  if (document.readyState === "complete") void register();
  else window.addEventListener("load", () => void register(), { once: true });
}

/** The update bar's Reload: tell the waiting worker to take over; controllerchange reloads. */
export function applyUpdate() { state.waiting?.postMessage({ type: "SKIP_WAITING" }); }

/** Ask for a new version now. Resolves true when one is waiting. */
export async function checkForUpdate(): Promise<boolean> {
  if (!state.reg) return false;
  set({ checking: true });
  try {
    await state.reg.update();
    // an update found here is still installing; give it a moment to land
    const w = state.reg.installing;
    if (w) await new Promise<void>((ok) => { const t = setTimeout(ok, 30_000); w.addEventListener("statechange", () => { if (w.state !== "installing") { clearTimeout(t); ok(); } }); });
    if (state.reg.waiting) set({ waiting: state.reg.waiting });
    return !!state.reg.waiting;
  } finally { set({ checking: false }); }
}

/** Ask the active worker something, over a MessageChannel. */
export function ask<T>(type: string, timeout = 5000): Promise<T | null> {
  const sw = navigator.serviceWorker?.controller;
  if (!sw) return Promise.resolve(null);
  return new Promise((ok) => {
    const ch = new MessageChannel();
    const t = setTimeout(() => ok(null), timeout);
    ch.port1.onmessage = (e) => { clearTimeout(t); ok(e.data as T); };
    sw.postMessage({ type }, [ch.port2]);
  });
}

// Periodic background sync: installed Chrome only, and only once the browser has granted it.
type PeriodicSync = { register(tag: string, o: { minInterval: number }): Promise<void>; getTags(): Promise<string[]> };
const periodic = (reg: ServiceWorkerRegistration) => (reg as unknown as { periodicSync?: PeriodicSync }).periodicSync;

/** Turn on the installed app's background refresh of its data cache (defineApp: refresh). */
export async function registerRefresh(reg = state.reg): Promise<"on" | "not allowed" | "not supported"> {
  const ps = reg && periodic(reg), tag = app().refresh?.tag;
  if (!ps || !tag) return "not supported";
  try {
    const p = await navigator.permissions.query({ name: "periodic-background-sync" as PermissionName });
    if (p.state !== "granted") return "not allowed";
    await ps.register(tag, { minInterval: 12 * 60 * 60 * 1000 });
    return "on";
  } catch { return "not allowed"; }
}

export async function refreshOn(): Promise<boolean> {
  const ps = state.reg && periodic(state.reg), tag = app().refresh?.tag;
  try { return !!ps && !!tag && (await ps.getTags()).includes(tag); } catch { return false; }
}

/** The number on the installed app's icon; 0 clears it. Unsupported browsers ignore it. */
export function setBadge(n: number) {
  const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  if (n > 0) void nav.setAppBadge?.(n).catch(() => {});
  else void nav.clearAppBadge?.().catch(() => {});
}
