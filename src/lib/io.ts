// One way to talk to the network, so the reader always sees that something is coming. io() is fetch, plus:
//  - while a call the reader waits on is out for more than 300 ms, the kit's busy cover stands over the content pane
//    with what is being read (components/IoCover, drawn by the header in every app), and the page under it is held
//    still (lib/hold); a quick answer never flashes it;
//  - `quiet: true` for what the reader is not waiting on (a poll, a live feed, a preference saved in passing): it
//    never shows the cover;
//  - a timeout (30 s unless given; `timeout: undefined` is the same as leaving it out, `0` waits for ever), so a call
//    that hangs settles as an error (a DOMException named TimeoutError) and the cover cannot stay up;
// - ioJson() reads the answer as JSON and turns a refusal into an IoError with the service's own words. The rest of
// the family, from an app's move onto it:
//  - ioUpload(): a body up with its progress, the cover a bar and a percentage (XHR: fetch cannot report an upload's
//    progress), for the one wait that is on bytes (a manuscript, a photograph);
//  - downloadFrom(): a file fetched under the cover, then handed to the browser to save, in place of an <a download> that
//    shows nothing while a slow zip is made;
//  - busy(): the cover for any wait the caller drives, with progress when it knows it; busyWhile() wraps a promise.
// Labels are written bare ("Opening your book"); the cover adds the ellipsis, so every app reads the same.
//
//   const r = await io("/api/v1/scan/start", { method: "POST", label: "Starting the scan" });
//   const list = await ioJson<Item[]>("/api/v1/items", { label: "Reading your items" });
//   const live = await io("/api/v1/status", { quiet: true });
//   const up = await ioUpload("/api/v1/books", file, { label: "Bringing your book" });
//   await downloadFrom("/api/v1/books/7/export.zip", { label: "Making your copy", filename: "book.zip" });
//   await busyWhile("Reading the file", file.arrayBuffer());
import { useSyncExternalStore } from "react";

export interface IoOptions extends RequestInit {
  /** what the cover says while this is out, bare ("Working" unless given); the cover adds the ellipsis */
  label?: string;
  /** a second, quieter line on the cover, for what the reader should know about the wait ("It can take a minute or two
   * when the model has to load"); */
  hint?: string;
  /** a call the reader is not waiting on: never shows the cover */
  quiet?: boolean;
  /** ms before it is given up (30 000); 0 waits for ever */
  timeout?: number;
}

export class IoError extends Error {
  status: number;
  body?: unknown;
  constructor(status: number, message: string, body?: unknown) { super(message); this.name = "IoError"; this.status = status; this.body = body; }
}

// ---------------------------------------------------------------- what the reader is waiting on
interface Out { id: number; label: string; hint: string; progress: number | null }
let out: Out[] = [];
let next = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

/** A wait the caller drives: the cover while it is out (after 300 ms), progress from 0 to 1 when known. */
export interface Busy { progress(fraction: number | null): void; done(): void }
export function busy(label: string, hint = ""): Busy {
  const o: Out = { id: ++next, label, hint, progress: null };
  out = [...out, o];
  emit();
  let over = false;
  return {
    progress(f) {
      if (over) return;
      const p = f == null || !Number.isFinite(f) ? null : Math.max(0, Math.min(1, f));
      if (p === o.progress) return;
      o.progress = p;
      out = [...out];
      emit();
    },
    done() { if (over) return; over = true; out = out.filter((x) => x !== o); emit(); },
  };
}

/** What the reader is waiting on now: whether anything, the oldest's label and its progress (null: not known). */
export interface IoState { busy: boolean; label: string; hint: string; count: number; progress: number | null }
let snap: IoState = { busy: false, label: "", hint: "", count: 0, progress: null };
function state(): IoState {
  const s = { busy: out.length > 0, label: out[0]?.label ?? "", hint: out[0]?.hint ?? "", count: out.length, progress: out[0]?.progress ?? null };
  if (s.busy !== snap.busy || s.label !== snap.label || s.hint !== snap.hint || s.count !== snap.count || s.progress !== snap.progress) snap = s;
  return snap;
}
export function useIo(): IoState {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, state, state);
}
export const ioState = state;
// for a check: what is out now, cover or not yet (a check can see a call before its 300 ms have passed)
if (typeof window !== "undefined") (window as unknown as { __io?: () => IoState }).__io = state;

// ---------------------------------------------------------------- calls
/** fetch, with the busy cover while the reader waits (unless `quiet`) and a timeout. */
export async function io(input: RequestInfo | URL, opts: IoOptions = {}): Promise<Response> {
  const { label = "Working", hint = "", quiet = false, timeout = 30_000, signal, ...init } = opts;
  const ctl = new AbortController();
  const timer = timeout > 0 ? setTimeout(() => ctl.abort(new DOMException(`No answer in ${Math.round(timeout / 1000)} s`, "TimeoutError")), timeout) : undefined;
  const stop = () => ctl.abort(signal?.reason);
  if (signal?.aborted) stop();
  signal?.addEventListener("abort", stop, { once: true });
  const b = quiet ? null : busy(label, hint);
  try {
    return await fetch(input, { ...init, signal: ctl.signal });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
    b?.done();
  }
}

/** The headers given, in any of fetch's three forms, with Accept set unless the caller set it. (Spreading a Headers
 * or a list of pairs into an object gives nothing: an app found its headers dropped.) */
function withAccept(h: HeadersInit | undefined, accept: string): Headers {
  const out = new Headers(h);
  if (!out.has("accept")) out.set("accept", accept);
  return out;
}

async function refusal(r: { status: number; text: () => Promise<string> }): Promise<IoError> {
  const text = await r.text();
  let body: unknown = undefined;
  try { body = text ? JSON.parse(text) : undefined; } catch { /* not JSON */ }
  const detail = body && typeof body === "object" && "detail" in body && typeof (body as { detail: unknown }).detail === "string" ? (body as { detail: string }).detail : "";
  return new IoError(r.status, detail || `The service said ${r.status}.`, body);
}

/** io(), read as JSON. A refusal (not 2xx) is an IoError carrying the service's own `detail` when it sends one. */
export async function ioJson<T = unknown>(input: RequestInfo | URL, opts: IoOptions = {}): Promise<T> {
  const r = await io(input, { ...opts, headers: withAccept(opts.headers, "application/json") });
  if (!r.ok) throw await refusal(r);
  const text = await r.text();
  if (!text) return undefined as T;
  // a 2xx that is not JSON (an HTML page from a call routed to the wrong place) is a refusal, not data: handed back as
  // text it was rendered as nothing
  try { return JSON.parse(text) as T; } catch { throw new IoError(r.status, "The answer was not what was asked for (not JSON).", text.slice(0, 200)); }
}

/** The answer to an upload: its status and body, as fetch's Response would give them. */
export interface Uploaded { ok: boolean; status: number; text(): Promise<string>; json<T = unknown>(): Promise<T> }

/** A body up, with its progress on the cover (a bar and a percentage). A refusal is an IoError, as ioJson's is.
 *  `onProgress` hears the fraction too. Not quiet: an upload is always waited on. */
export function ioUpload(url: string, body: Blob | FormData | ArrayBuffer | string,
  opts: { label?: string; hint?: string; method?: string; headers?: HeadersInit; timeout?: number; onProgress?: (fraction: number) => void; signal?: AbortSignal } = {}): Promise<Uploaded> {
  const { label = "Sending", hint = "", method = "POST", headers, timeout = 0, onProgress, signal } = opts;
  const b = busy(label, hint);
  b.progress(0);
  return new Promise<Uploaded>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open(method, url);
    new Headers(headers).forEach((v, k) => x.setRequestHeader(k, v));
    if (timeout > 0) x.timeout = timeout;
    x.upload.onprogress = (e) => { if (e.lengthComputable && e.total > 0) { b.progress(e.loaded / e.total); onProgress?.(e.loaded / e.total); } };
    const end = () => { b.done(); signal?.removeEventListener("abort", abort); };
    const abort = () => x.abort();
    signal?.addEventListener("abort", abort, { once: true });
    x.onload = async () => {
      end();
      const text = x.responseText;
      const r = { ok: x.status >= 200 && x.status < 300, status: x.status, text: async () => text, json: async <T,>() => JSON.parse(text) as T };
      if (!r.ok) reject(await refusal(r)); else resolve(r);
    };
    x.onerror = () => { end(); reject(new TypeError("The upload did not reach the server.")); };
    x.ontimeout = () => { end(); reject(new DOMException(`No answer in ${Math.round(timeout / 1000)} s`, "TimeoutError")); };
    x.onabort = () => { end(); reject(signal?.reason ?? new DOMException("Stopped", "AbortError")); };
    x.send(body);
  });
}

/** A file fetched under the cover, then handed to the browser to save as `filename` (else the name the server gives,
 *  else the address's last part). For a file made on request (a zip, an export), which an <a download> would fetch
 *  with nothing on screen. Held in memory while it is saved, so for files of tens of MB, not gigabytes. */
export async function downloadFrom(url: string, opts: IoOptions & { filename?: string } = {}): Promise<void> {
  const { filename, ...pass } = opts;
  const r = await io(url, { label: "Getting your file", timeout: 120_000, ...pass });
  if (!r.ok) throw await refusal(r);
  const blob = await r.blob();
  const given = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(r.headers.get("content-disposition") ?? "")?.[1];
  const name = filename ?? (given ? decodeURIComponent(given) : decodeURIComponent(new URL(url, location.href).pathname.split("/").pop() || "download"));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
}

/** downloadFrom's first name: lib/download has its own download(blob, name), for a file made in the page,
 * so this one is named for where it fetches from; the old name stays a while. */
export const download = downloadFrom;

/** The busy cover for any wait that is not a fetch: shown while `work` is out (after 300 ms), its result passed on. */
export async function busyWhile<T>(label: string, work: Promise<T>, hint = ""): Promise<T> {
  const b = busy(label, hint);
  try { return await work; } finally { b.done(); }
}
