// lib/copylater (the sharing engine's E2): a copy that waits on the network. The write is begun in the tap with a
// promise in the ClipboardItem, the wait face is up while the words are on the way, the clipboard gets only real
// words, and every way it can go settles with something the caller can show.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { canCopyLater, copyLater } from "../src/lib/copylater";
import { ioState } from "../src/lib/io";

const g = globalThis as unknown as { ClipboardItem?: unknown; navigator: { clipboard?: unknown } };
const realItem = g.ClipboardItem, realClip = g.navigator.clipboard;
let board: string | null = null, writes = 0, writeTexts = 0;
let refuseItem = false, refuseText = false;

class FakeItem { constructor(public data: Record<string, Promise<Blob> | Blob>) {} static supports(t: string) { return t === "text/plain"; } }
const clipboard = {
  write: (items: FakeItem[]) => {
    writes++;
    if (refuseItem) return Promise.reject(new DOMException("no", "NotAllowedError"));
    return Promise.resolve(items[0].data["text/plain"]).then(async (b) => { board = await b.text(); });
  },
  writeText: (s: string) => { writeTexts++; if (refuseText) return Promise.reject(new DOMException("no", "NotAllowedError")); board = s; return Promise.resolve(); },
};
const later = <T,>(v: T, ms = 30) => new Promise<T>((ok) => setTimeout(() => ok(v), ms));

beforeEach(() => {
  board = null; writes = 0; writeTexts = 0; refuseItem = false; refuseText = false;
  g.ClipboardItem = FakeItem;
  Object.defineProperty(g.navigator, "clipboard", { value: clipboard, configurable: true });
});
afterEach(() => {
  g.ClipboardItem = realItem;
  Object.defineProperty(g.navigator, "clipboard", { value: realClip, configurable: true });
});

test("the write is begun in the tap, before the words are known, and filled when they come; the wait face is up meanwhile", async () => {
  const p = copyLater(later("https://box.example.com/vignette/abcd2345/c"), "Making the link");
  expect(writes).toBe(1);   // already, with the tap still on the stack
  expect([ioState().busy, ioState().label]).toEqual([true, "Making the link"]);
  expect(await p).toEqual({ ok: true, text: "https://box.example.com/vignette/abcd2345/c", how: "tap" });
  expect(board).toBe("https://box.example.com/vignette/abcd2345/c");
  expect(ioState().busy).toBe(false);
  expect(writeTexts).toBe(0);
});

test("a browser that refuses the item: the words are written once known, the plain way", async () => {
  refuseItem = true;
  expect(await copyLater(later("https://x.test/a"), "Making the link")).toEqual({ ok: true, text: "https://x.test/a", how: "after" });
  expect([writes, writeTexts, board]).toEqual([1, 1, "https://x.test/a"]);
});

test("a browser with no ClipboardItem writes the words once known", async () => {
  g.ClipboardItem = undefined;
  expect(canCopyLater()).toBe(false);
  expect(await copyLater(later("https://x.test/b"), "Making the link")).toEqual({ ok: true, text: "https://x.test/b", how: "after" });
  expect([writes, writeTexts]).toEqual([0, 1]);
});

test("refused both ways: not copied, and the words come back to be shown for copying by hand", async () => {
  refuseItem = true; refuseText = true;
  expect(await copyLater(later("https://x.test/c"), "Making the link")).toEqual({ ok: false, text: "https://x.test/c" });
  expect(board).toBeNull();
  expect(ioState().busy).toBe(false);
});

test("no words (null, a failure, or none in time): nothing is put on the clipboard, and it settles", async () => {
  expect(await copyLater(later(null), "x")).toEqual({ ok: false, text: null });
  expect(await copyLater(Promise.reject(new Error("down")), "x")).toEqual({ ok: false, text: null });
  const t0 = Date.now();
  expect(await copyLater(new Promise<string>(() => {}), "x", 60)).toEqual({ ok: false, text: null });
  expect(Date.now() - t0).toBeLessThan(1000);
  expect([board, writeTexts, ioState().busy]).toEqual([null, 0, false]);
});

test("canCopyLater follows ClipboardItem.supports where the browser has it", () => {
  expect(canCopyLater()).toBe(true);
  g.ClipboardItem = class { static supports() { return false; } };
  expect(canCopyLater()).toBe(false);
  g.ClipboardItem = class {};   // older: no supports(), so the write's own refusal says
  expect(canCopyLater()).toBe(true);
});
