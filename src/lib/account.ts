// Who is signed in, as the rest of the kit asks it. This kit has no sign-in, so nobody ever is: nothing here asks a
// server for anything, and what a reader picks stays on their device. An app that brings a sign-in of its own puts it
// in this file's place, with the same names.
import { create } from "zustand";

export interface MeUser { id: string; handle: string; name: string; pic: string | null }

/** One thing an account would keep for its reader: a sign-in's own file would read and write each. */
export interface PrefSlot { key: string; get: () => unknown; set: (v: unknown, at?: string) => void; optional?: boolean }
const slots: PrefSlot[] = [];
export function registerPref(slot: PrefSlot) { if (!slots.some((s) => s.key === slot.key)) slots.push(slot); }

interface AccountState {
  /** the question has been answered: `me` null then means nobody is signed in */
  loaded: boolean;
  reached: boolean;
  me: MeUser | null;
  prefsAt: string | null;
  load: () => Promise<void>;
  /** whether an account took the reader's settings: never, here */
  savePrefs: (keepalive?: boolean) => Promise<boolean>;
}

export const useAccount = create<AccountState>()(() => ({
  loaded: true, reached: true, me: null, prefsAt: null,
  load: async () => {},
  savePrefs: async () => false,
}));

/** What this device is called, for the name of a second copy of a file. */
export function deviceName(): string {
  const ua = navigator.userAgent;
  return /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android phone" : /Mac/.test(ua) ? "Mac"
    : /Windows/.test(ua) ? "Windows computer" : /CrOS/.test(ua) ? "Chromebook" : /Linux/.test(ua) ? "Linux computer" : "A device";
}
