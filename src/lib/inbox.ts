// Things shared into the app from another app (the phone's Share menu; manifest share_target).
// Kept on this device only, newest first, at most 50. localStorage can be absent or throw; every
// call guards.
import { key } from "../app";
export interface Shared { at: string; title: string; text: string; url: string; files?: number }

const KEY = () => key("inbox");
const MAX = 50;

export function readInbox(): Shared[] {
  try { return JSON.parse(localStorage.getItem(KEY()) ?? "[]") as Shared[]; } catch { return []; }
}

function write(items: Shared[]) {
  try { localStorage.setItem(KEY(), JSON.stringify(items.slice(0, MAX))); } catch { /* no storage */ }
}

/** Android often sends the link inside the text, with no url field; pull it out. */
export function addShared(title: string, text: string, url: string, files = 0): Shared {
  if (!url) {
    const m = text.match(/https?:\/\/\S+/);
    if (m) { url = m[0]; text = text.replace(m[0], "").trim(); }
  }
  const item: Shared = { at: new Date().toISOString(), title, text, url, ...(files ? { files } : {}) };
  write([item, ...readInbox()]);
  return item;
}

export function removeShared(at: string) { write(readInbox().filter((s) => s.at !== at)); }
export function clearInbox() { write([]); }
