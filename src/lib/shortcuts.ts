// The reader's shortcuts: up to eight big buttons at the top of the sensors page (and any page the
// page builder makes). Kept on the device and on the account. Only ids from the app's choices are
// kept (defineApp: shortcuts), so a stored or synced list can never point anywhere else.
import { useSyncExternalStore } from "react";
import { app, key } from "../app";

export interface Shortcut { id: string; label: string; href: string }

/** The shortcuts the kit's own pages offer; an app lists these and its own. */
export const KIT_SHORTCUTS: Shortcut[] = [
  { id: "sensors", label: "Sensors", href: "/sensors" },
  { id: "theme", label: "Themes", href: "/theme" },
  { id: "app", label: "This app", href: "/app" },
  { id: "share", label: "Shared with the app", href: "/share" },
];
export const choices = (): Shortcut[] => app().shortcuts ?? KIT_SHORTCUTS;
export const MAX_SHORTCUTS = 8;
const defaults = () => app().defaultShortcuts ?? ["theme", "app"];
const KEY = () => key("shortcuts");

export const cleanShortcuts = (x: unknown): string[] =>
  Array.isArray(x) ? [...new Set(x.filter((id): id is string => typeof id === "string" && choices().some((c) => c.id === id)))].slice(0, MAX_SHORTCUTS) : [...defaults()];

let ids: string[] | null = null;
const now = (): string[] => {
  if (!ids) { try { const s = localStorage.getItem(KEY()); ids = s ? cleanShortcuts(JSON.parse(s)) : [...defaults()]; } catch { ids = [...defaults()]; } }
  return ids;
};
const subs = new Set<() => void>();

export function useShortcuts(): string[] {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, now, now);
}
export const shortcutIds = () => now();
export function setShortcuts(next: unknown) {
  ids = cleanShortcuts(next);
  try { localStorage.setItem(KEY(), JSON.stringify(ids)); } catch { /* no storage */ }
  subs.forEach((f) => f());
}
