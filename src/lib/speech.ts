// The phone's voice and its ear: reading text aloud (speechSynthesis, on every phone and computer) and turning speech
// into text (SpeechRecognition: Chrome and Edge, and Safari on iPhone, iPad and Mac; not Firefox). Both run in the
// browser; Chrome sends what it hears to Google's recognizer, Safari to Apple's or on the device. For a reader with low
// vision, reading aloud is the point; dictation saves typing on a phone.
//
// Reading is queued a block at a time (a heading, a paragraph, a list item), not as one long utterance: Chrome cuts a
// long one off after about fifteen seconds, and a block at a time lets a page show which block is being read.
import { useSyncExternalStore } from "react";

export const canSpeak = () => typeof speechSynthesis !== "undefined" && typeof SpeechSynthesisUtterance !== "undefined";
type Rec = { new (): SpeechRec };
interface SpeechRec extends EventTarget {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
const Recognition = (): Rec | null => (typeof window === "undefined" ? null : ((window as unknown as { SpeechRecognition?: Rec; webkitSpeechRecognition?: Rec }).SpeechRecognition
  ?? (window as unknown as { webkitSpeechRecognition?: Rec }).webkitSpeechRecognition ?? null));
export const canListen = () => !!Recognition();

const RATE_KEY = "tc:speech-rate";
/** How fast to read, 0.6 to 1.6; kept on this device. */
export function speechRate(): number { try { const r = Number(localStorage.getItem(RATE_KEY)); return r >= 0.6 && r <= 1.6 ? r : 1; } catch { return 1; } }
export function setSpeechRate(r: number) { try { localStorage.setItem(RATE_KEY, String(Math.max(0.6, Math.min(1.6, r)))); } catch { /* no storage */ } }

// ------------------------------------------------------------------ reading aloud

export type Reading = { state: "idle" | "speaking" | "paused"; at: number; of: number };
let reading: Reading = { state: "idle", at: 0, of: 0 };
const subs = new Set<() => void>();
const set = (r: Reading) => { reading = r; subs.forEach((f) => f()); };
/** Where reading aloud is: idle, speaking or paused, and which block of how many. */
export const useReading = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => reading, () => reading);

let run = 0;
/** Read these blocks aloud, one after another. `onBlock` hears which one is being read (-1 when done). Must start from a
 *  press on iPhone: Safari speaks only after one. */
export function speak(blocks: string[], onBlock?: (i: number) => void, lang = document.documentElement.lang || "en-US") {
  if (!canSpeak()) throw new Error("This browser cannot read aloud.");
  stopSpeaking();
  const mine = ++run, todo = blocks.map((b) => b.replace(/\s+/g, " ").trim()).filter(Boolean);
  const next = (i: number) => {
    if (mine !== run) return;
    if (i >= todo.length) { onBlock?.(-1); set({ state: "idle", at: 0, of: 0 }); return; }
    const u = new SpeechSynthesisUtterance(todo[i]);
    u.lang = lang; u.rate = speechRate();
    u.onend = () => next(i + 1);
    u.onerror = (e) => { if (e.error === "interrupted" || e.error === "canceled") return; next(i + 1); };
    onBlock?.(i);
    set({ state: "speaking", at: i, of: todo.length });
    speechSynthesis.speak(u);
  };
  next(0);
}
export function pauseSpeaking() { if (reading.state === "speaking") { speechSynthesis.pause(); set({ ...reading, state: "paused" }); } }
export function resumeSpeaking() { if (reading.state === "paused") { speechSynthesis.resume(); set({ ...reading, state: "speaking" }); } }
export function stopSpeaking() { run++; if (canSpeak()) speechSynthesis.cancel(); if (reading.state !== "idle") set({ state: "idle", at: 0, of: 0 }); }

/** The blocks of a page worth reading: headings, paragraphs, list items, terms and their meanings, in order; not
 *  buttons, navigation, code or anything hidden. */
export function blocksOf(root: Element): HTMLElement[] {
  const out: HTMLElement[] = [];
  for (const el of root.querySelectorAll<HTMLElement>("h1, h2, h3, h4, p, li, dt, dd, figcaption, blockquote, td, th")) {
    if (el.closest("nav, button, pre, code, [aria-hidden=true], [hidden], .zoo-code, .no-read")) continue;
    if (el.parentElement?.closest("h1, h2, h3, h4, p, li, dt, dd, figcaption, blockquote, td, th")) continue;   // read with the block around it
    if (!el.offsetParent && getComputedStyle(el).position !== "fixed") continue;
    if ((el.innerText || "").trim()) out.push(el);
  }
  return out;
}

// ------------------------------------------------------------------ dictation

/** Listen once, until the speaker stops: `onText` hears the words so far (final false) and the finished line (true).
 *  Returns a stop. Must start from a press. */
export function listen(onText: (text: string, final: boolean) => void, onEnd: (error?: string) => void, lang = document.documentElement.lang || "en-US"): () => void {
  const R = Recognition();
  if (!R) { onEnd("This browser cannot take dictation."); return () => {}; }
  const r = new R();
  r.lang = lang; r.continuous = false; r.interimResults = true;
  let said = "", failed: string | undefined;
  r.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i];
      if (res.isFinal) said += res[0].transcript; else interim += res[0].transcript;
    }
    onText((said + interim).trim(), false);
  };
  r.onerror = (e) => { failed = e.error === "not-allowed" || e.error === "service-not-allowed" ? "The microphone was refused. Allow it for this site to dictate."
    : e.error === "no-speech" ? "Nothing was heard." : e.error === "network" ? "Dictation needs the network here." : e.error === "aborted" ? undefined : `Dictation stopped (${e.error}).`; };
  r.onend = () => { if (said.trim()) onText(said.trim(), true); onEnd(failed); };
  r.start();
  return () => r.stop();
}
