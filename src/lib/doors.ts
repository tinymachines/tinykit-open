// The Menu's inventory: every address the app has, sorted into doors (widgets/tc-doors.js), each
// opening a room of pages. The inventory is the app's (defineApp: doors); this file is its shape and
// the keys. A page's `key` names what it takes ("signin", "gpu", "bench+gpu"); the app says which
// keys are missing right now, each with the words the Menu shows on a locked page.
import { app } from "../app";

/** `icon`: an image's address (an SVG in the app's public/), drawn before the title as a mask in `tint`, a CSS colour
 *  (a token such as "var(--fleet)" reaches into the Menu), or in the row's ink without one. Decorative: the title says it. */
export interface DoorPage { href: string; title: string; hint?: string; group?: string; key?: string; me?: boolean; icon?: string; tint?: string }
export interface Door { id: string; title: string; hint: string; pages: DoorPage[] }

/** What the reader is and has right now; a false means that key is missing and its pages are locked. */
export interface Reader { signedIn: boolean; gpu: boolean; camera: boolean; bench: boolean }

/** The missing keys the kit knows, each with the words the Menu shows on a locked page. */
export function keysFor(r: Reader): Record<string, string> {
  const k: Record<string, string> = {};
  if (!r.bench) k.bench = "switched off on your account";
  if (!r.gpu) k.gpu = "needs a GPU this browser can reach";
  if (!r.camera) k.camera = "needs a camera";
  if (!r.signedIn) k.signin = "sign in first";
  return k;
}

/** Every address in the inventory, once each. */
export function doorPaths(): string[] { return app().doors.flatMap((d) => d.pages.map((p) => p.href)); }
