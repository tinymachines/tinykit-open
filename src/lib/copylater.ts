// A copy that waits on the network (the sharing engine's E2). The pattern for any copy whose words are not known at
// the tap: a share link the engine makes, a signed link, a code the server hands out.
//
// Safari lets a page write to the clipboard only from inside a tap, and a write begun after a network wait may be
// refused there. So the write is begun AT the tap, with a ClipboardItem whose text/plain value is a promise: the
// browser holds the tap's permission and fills the clipboard when the promise settles (WebKit's own pattern, the
// Async Clipboard API of Safari 13.1). While it waits, the kit's wait face (lib/io busy(): the cover after 300 ms, so
// a quick answer never shows it); after, the caller says what came of it.
//
// The rules it keeps:
//  - call it straight from the tap's handler, before any await: the tap is what lets the write happen;
//  - the promise gives the words only when they are real (a link the engine has made, not an id it will make later),
//    or null for nothing to copy: the clipboard never holds a link that does not work yet;
//  - it never throws and never waits for ever (`wait`, 12 s unless given): it settles as copied, or not copied with
//    the words when there are any, so the caller can show them to be copied by hand.
// Where a browser has no ClipboardItem, or refuses this one, the words are written with writeText once they are known
// (Chrome and Firefox allow it a few seconds after a tap; Safari may not); where that is refused too, the result says
// so and carries the words.
//
//   const r = await copyLater(linkFor(page), t("kit.share.making"));
//   setSaid(r.ok ? t("kit.share.linkCopied") : t("kit.share.selectLink"));
import { busy } from "./io";

export type Copied =
  /** on the clipboard: by the tap's own write ("tap"), or written once known ("after") */
  | { ok: true; text: string; how: "tap" | "after" }
  /** not on the clipboard: `text` is the words to show for copying by hand, null when there were none */
  | { ok: false; text: string | null };

/** Whether this browser takes a promise in a ClipboardItem's text (it has the constructor and a clipboard that
 *  writes items). A browser that has them but refuses a promise is caught by the write's refusal. */
export function canCopyLater(): boolean {
  if (typeof ClipboardItem !== "function" || typeof navigator === "undefined" || !navigator.clipboard?.write) return false;
  const supports = (ClipboardItem as unknown as { supports?: (t: string) => boolean }).supports;
  return typeof supports === "function" ? supports("text/plain") : true;
}

/** Copy words that are not known yet. Call it from the tap, before any await. `label` is what the wait face says
 *  (bare: the cover adds the ellipsis). */
export function copyLater(text: Promise<string | null>, label: string, wait = 12_000): Promise<Copied> {
  const face = busy(label);
  let timer: ReturnType<typeof setTimeout> | undefined;
  // the words, or null: never rejects, never later than `wait`
  const words = Promise.race([
    text.then((t) => (typeof t === "string" && t ? t : null), () => null),
    new Promise<null>((ok) => { timer = setTimeout(() => ok(null), wait); }),
  ]).finally(() => clearTimeout(timer));
  let tap: Promise<void> | null = null;
  if (canCopyLater()) {
    const blob = words.then((t) => (t === null ? Promise.reject(new Error("nothing to copy")) : new Blob([t], { type: "text/plain" })));
    blob.catch(() => { /* the write's own refusal says it */ });
    try { tap = navigator.clipboard.write([new ClipboardItem({ "text/plain": blob })]); } catch { tap = null; }
    tap?.catch(() => { /* answered below */ });
  }
  return (async (): Promise<Copied> => {
    try {
      const t = await words;
      if (t === null) return { ok: false, text: null };
      if (tap) { try { await tap; return { ok: true, text: t, how: "tap" }; } catch { /* refused: try the plain way */ } }
      try { await navigator.clipboard.writeText(t); return { ok: true, text: t, how: "after" }; }
      catch { return { ok: false, text: t }; }
    } finally { face.done(); }
  })();
}
