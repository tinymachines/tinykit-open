// Run a long job somewhere else (an app's API in front of a service), follow it to the end, and keep what it made on
// this device (lib/shelf). Built for an app's YouTube transcripts (a job of half a minute to several); written once
// for every job tool, so a second tool brings only its own submit, poll, result and keep.
//
//   const job = useJob(spec)                     spec: JobSpec, or null until the app knows its limits
//   <WorkButton label="Get it" working="Sending" onPress={() => job.run(input)} done="" />
//   {job.phase !== "idle" && <JobProgress label=... steps=... at={job.at} phase={job.phase} sent={job.sent!} ... />}
//
// What it does:
// - run(input): submits, notes the job on the shelf's pending list (lib/shelf `pending`), then asks how it is going at
//   the spec's pace. adopt(status, input) follows a job the app found instead (one it may have started already).
// - A reload, or a second visit, picks it up again: on mount the pending list is read, and a job on it is followed
//   from its last noted state (`resumed`). One job a shelf is followed at a time: run() and adopt() drop the note of
//   the job before when it is not under way here (lost, or failed with its note kept), so no older note is left behind
//   to come back days later; its result, if any, stays where it was made. When a shelf still holds several notes (two
//   tabs started two jobs), the newest is followed and the others wait for a later visit.
// - One tab asks: a Web Lock per job (`job:<id>`). The tab holding it posts each answer on a BroadcastChannel; every
//   other tab is a `follower` and shows what it hears, and takes over if the asking tab closes or goes out of view.
//   A tab that ends a job with its note kept writes the end into the note (`last.ended`) before it lets the lock go,
//   so a follower granted the lock before the news arrives takes the end from the note instead of asking again.
//   Without Web Locks every tab asks (the app's reads are cheap, and its API guards submits).
// - Asking pauses while the page is out of view or the device is offline, and goes on when it is back. A read that
//   fails never ends the job: `retryIn` counts down to the next try.
// - Past `limitSeconds` with no end, it stops asking: phase "lost" (Ask once more, or Forget it).
// - Done with its files ready: phase "fetching", the result is brought here and kept on the shelf, the pending note
//   goes, phase "done" with the head kept. A device with no room, a read that failed or a shape the app does not know
//   keeps the pending note, so bringAgain() can try again (a reload tries too). No room or a browser that keeps
//   nothing says so in `notKept` ("full", "closed"); with "closed" the record is held in memory (`memory`, and
//   jobMemory(shelf) after a remount), so the page can still show it and save it as a file until it is left. It is
//   held for the reader it was brought for (lib/shelf shelfReader): a change of account lets it go. A store that waits
//   on another tab with an older copy of the site (lib/shelf ShelfBlocked) is neither: it says so in the store's own
//   words and keeps the note, so closing that tab and bringing it again keeps it.
// - An end that is not done says where it came (`stage`): the submit ("submit": refused, `refused` set, or it failed),
//   while it was followed ("poll"), or while its result was brought here ("result").
//
// The words a person reads are the app's: what it throws (JobRefused, JobGone, JobWrong, or any Error) carries them,
// and `words` replaces the few the kit says itself (failed, cancelled, gone, lost, and full and closed for a result
// that is not kept). jobNote() makes the line about how it is being followed, in plain words an app may keep or
// replace.
//
// No module-level app() call: the channel is opened on first use (key("job")).
import { useEffect, useRef, useState } from "react";
import { key } from "../app";
import { pending, shelf, shelfReader, sizeOf, ShelfBlocked, ShelfClosed, ShelfFull, type PendingJob, type ShelfHead, type ShelfItem } from "./shelf";
import { spoken } from "./clock";
import { useAccount } from "./account";
import { isOnline as online } from "../hooks/useOnline";

export type JobState = "queued" | "working" | "done" | "failed" | "cancelled";
/** The one status shape an app's API hands the kit. */
export interface JobStatus {
  id: string; state: JobState; step?: string | null; message?: string | null; percent?: number | null;
  created_at: string; started_at?: string | null; ended_at?: string | null; error?: string | null;
  /** the result can be read now; when left out, a done job is taken as ready */
  files_ready?: boolean;
}
export type Phase = "idle" | "sending" | "queued" | "working" | "fetching" | "done" | "failed" | "lost" | "paused";

/** The few things the kit itself says about a job; an app gives its own. */
export interface JobWords {
  /** the job ended in failure at the service */
  failed: string;
  /** the job was stopped at the service */
  cancelled: string;
  /** the service no longer knows the job (when JobGone carries no words of its own) */
  gone: string;
  /** no end within limitSeconds */
  lost: string;
  /** the result was brought here but the device has no room for it (lib/shelf ShelfFull); `notKept` is "full". Left
   *  out, the store's own words are said. */
  full: string;
  /** the result was brought here but this browser keeps nothing (lib/shelf ShelfClosed); `notKept` is "closed" and
   *  `memory` holds the record until the page is left. Left out, the store's own words are said. */
  closed: string;
}

/** Where a job that ended badly ended: its submit refused or failed ("submit"), while it was followed (a read refused,
 *  the job gone, failed or stopped at the service, or lost: "poll"), or while its result was brought here ("result"). */
export type JobStage = "submit" | "poll" | "result";

export interface JobSpec<I, R> {
  /** where results and pending jobs live (lib/shelf) */
  shelf: string;
  /** throws JobRefused(words, { status, follow? }) when the API will not start it */
  submit(input: I): Promise<JobStatus>;
  /** throws JobGone on a 404, JobRefused on a 401 or 403 (it stops asking, the job stays noted); anything else is a
   *  read that failed, tried again */
  poll(id: string): Promise<JobStatus>;
  /** throws JobWrong(words) for a result that is not this input's */
  result(id: string, s: JobStatus, input: I): Promise<R>;
  /** the record kept on the shelf */
  keep(r: R, input: I, s: JobStatus): { id: string; title: string; sub?: string; v: number; meta?: Record<string, unknown>; body: unknown };
  /** from the app's API, never typed in the page */
  limitSeconds: number;
  /** ms to the next ask, from seconds since it was sent; default 2 s to 20 s, 5 s to 3 min, 15 s after */
  pace?(elapsedS: number): number;
  /** "video oqwZrLHgpsY" */
  label(input: I): string;
  words?: Partial<JobWords>;
  /** seconds before asking again after a read that failed; default 20 */
  retrySeconds?: number;
}

export class JobGone extends Error { constructor(m = "") { super(m); this.name = "JobGone"; } }
export class JobRefused extends Error {
  status: number; follow?: JobStatus[];
  constructor(m: string, o: { status: number; follow?: JobStatus[] }) { super(m); this.name = "JobRefused"; this.status = o.status; this.follow = o.follow; }
}
export class JobWrong extends Error { constructor(m: string) { super(m); this.name = "JobWrong"; } }

export interface Job<I> {
  phase: Phase;
  /** the last answer heard */
  status: JobStatus | null;
  /** the step it is at, for JobProgress: "sent", "queued", the service's step (or "working"), "bring", "done"; after a
   *  failure, the last one reached */
  at: string;
  /** the app's words (what it threw) or the kit's (`words`), when failed or lost */
  error: string | null;
  /** a refusal on submit or on a read: its HTTP status, and the jobs the API says are running (to offer "Follow it") */
  refused: { status: number; follow?: JobStatus[] } | null;
  /** where it ended, when it ended badly (failed or lost); null otherwise. A refused submit is stage "submit" with
   *  `refused` set; a refused read is stage "poll" with `refused` set. */
  stage: JobStage | null;
  /** why a result that was brought here is not kept: no room ("full") or a browser that keeps nothing ("closed") */
  notKept: "full" | "closed" | null;
  /** with `notKept` "closed", the record as it would have been kept, in memory only (jobMemory has it too, after a
   *  remount); the next result, a forget() or the end of the visit lets it go */
  memory: ShelfItem<unknown> | null;
  /** the record kept, when done */
  kept: ShelfHead | null;
  input: I | null;
  /** picked up again from the pending list (a reload, another visit) */
  resumed: boolean;
  /** another tab is asking; this one shows what it hears */
  follower: boolean;
  offline: boolean;
  /** seconds to the next try after a read that failed */
  retryIn: number | null;
  /** ISO, when it was sent */
  sent: string | null;
  /** ISO, when it ended here (done, failed or lost) */
  ended: string | null;
  /** the job is noted on the pending list still (bringAgain or askAgain can go on with it) */
  noted: boolean;
  /** resolves once submitted (or refused: then phase is "failed" and `refused` says why); never throws */
  run(input: I): Promise<void>;
  /** follow a job the API found (the 504 case, or "Follow it" on a 409) */
  adopt(s: JobStatus, input: I): Promise<void>;
  /** try again to bring a made result here (after no room, a read that failed, a shape not known) */
  bringAgain(): Promise<void>;
  /** ask once more after "lost" (or a refused read) */
  askAgain(): Promise<void>;
  /** stop following it and drop the pending note; the job itself is not touched */
  forget(): Promise<void>;
}

type View<I> = Omit<Job<I>, "run" | "adopt" | "bringAgain" | "askAgain" | "forget">;
const IDLE: View<never> = { phase: "idle", status: null, at: "sent", error: null, refused: null, stage: null, notKept: null, memory: null, kept: null, input: null, resumed: false, follower: false, offline: false, retryIn: null, sent: null, ended: null, noted: false };

/** The last result of each shelf that this browser would not keep (ShelfClosed), in memory only, by shelf: one a
 *  shelf, replaced by the next. A page shows it from here after it is opened again within the visit (a reading view
 *  that remounts). */
const memories = new Map<string, ShelfItem<unknown>>();
/** The record a job on this shelf brought but could not keep, while the page is open (and, given `id`, only that one). */
export function jobMemory(shelfName: string, id?: string): ShelfItem<unknown> | null {
  const m = memories.get(shelfName) ?? null;
  return m && m.who === shelfReader() && (id === undefined || m.id === id) ? m : null;
}
/** Let it go; with no shelf named, every shelf's. A change of account needs no call: a record held for another reader
 *  is never handed out, and the runner lets it go when the account changes. */
export function forgetJobMemory(shelfName?: string): void {
  if (shelfName === undefined) memories.clear(); else memories.delete(shelfName);
}

/** The kit's pace: every 2 s for 20 s, every 5 s to 3 minutes, every 15 s after. */
export const defaultPace = (s: number) => (s < 20 ? 2000 : s < 180 ? 5000 : 15000);

const RUNNING: Phase[] = ["sending", "queued", "working", "fetching", "paused"];
/** Still under way here (sent and not ended). */
export const running = (p: Phase) => RUNNING.includes(p);

/** The step id for a status: queued, the service's step while working (or "working"), done. */
function atOf(s: JobStatus): string {
  if (s.state === "queued") return "queued";
  if (s.state === "working") return s.step || "working";
  if (s.state === "done") return "bring";
  return "";
}
const lastOf = (s: JobStatus) => ({ state: s.state, step: s.step ?? null, percent: s.percent ?? null, message: s.message ?? null, at: new Date().toISOString() });
const phaseOfLast = (st: unknown): Phase => (st === "queued" ? "queued" : "working");

/** A line about how the job is being followed, in plain words, for JobProgress's `note`; null when there is nothing
 * to say. An app may use its own. */
export function jobNote(j: Pick<Job<unknown>, "phase" | "resumed" | "follower" | "offline" | "retryIn" | "sent">, now = Date.now()): string | null {
  if (!running(j.phase)) return null;
  if (j.offline) return "This device is offline. The job keeps running where it was sent; this page will look again when you are back online.";
  if (j.retryIn != null) return `Lost touch with the service. Trying again in ${j.retryIn} ${j.retryIn === 1 ? "second" : "seconds"}.`;
  if (j.follower) return "Another tab is following this job; this one will show it when it is kept.";
  if (j.resumed && j.sent) {
    const s = Math.max(0, Math.round((now - Date.parse(j.sent)) / 1000));
    return `Picked up again: sent ${s < 60 ? `${s} ${s === 1 ? "second" : "seconds"}` : spoken(s - (s % 60))} ago, before this page was opened.`;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------------
// the runner: one per useJob; it owns the asking, the lock, the channel and the pending note
// ---------------------------------------------------------------------------------------------------------------

interface Heard<I> { shelf: string; id: string; view: Partial<View<I>> }

/** Wait ms, or less when the signal aborts. */
const wait = (ms: number, signal: AbortSignal) => new Promise<void>((resolve) => {
  if (signal.aborted) { resolve(); return; }
  const t = setTimeout(done, ms);
  function done() { clearTimeout(t); signal.removeEventListener("abort", done); resolve(); }
  signal.addEventListener("abort", done);
});
const hidden = () => typeof document !== "undefined" && document.visibilityState === "hidden";
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

class Runner<I, R> {
  spec: JobSpec<I, R>;
  v: View<I> = { ...IDLE };
  id: string | null = null;
  private ctl: AbortController | null = null;
  private loop: Promise<void> = Promise.resolve();
  private leading = false;
  private chan: BroadcastChannel | null = null;
  private dead = false;
  private retryTimer: ReturnType<typeof setInterval> | null = null;

  private show: (v: View<I>) => void;
  constructor(spec: JobSpec<I, R>, show: (v: View<I>) => void) { this.spec = spec; this.show = show; }

  private set(p: Partial<View<I>>, tell = false) {
    if (this.dead) return;
    this.v = { ...this.v, ...p };
    this.show(this.v);
    if (tell && this.id) this.post({ shelf: this.spec.shelf, id: this.id, view: this.share() });
  }
  /** what another tab may take from this one: the job, not how this tab follows it */
  private share(): Partial<View<I>> {
    const { phase, status, at, error, refused, stage, notKept, kept, input, sent, ended, noted } = this.v;
    return { phase, status, at, error, refused, stage, notKept, kept, input, sent, ended, noted };
  }
  /** the kit's own words for an end at the service, the app's where it gives them; no room and a browser that keeps
   *  nothing fall back to the store's own words, in bring() */
  private words(): Omit<JobWords, "full" | "closed"> {
    const w = this.spec.words ?? {};
    return {
      failed: w.failed ?? "The job failed where it was sent. Nothing was kept.",
      cancelled: w.cancelled ?? "The job was stopped before it finished. Nothing was kept.",
      gone: w.gone ?? "The service no longer has this job. Nothing was kept.",
      lost: w.lost ?? `No word about this job after ${spoken(this.spec.limitSeconds)}, so this page stopped asking. Nothing was kept.`,
    };
  }
  /** the account changed: a record held in memory for another reader goes, from here and from the page */
  readerChanged() {
    const who = shelfReader();
    for (const [k, m] of memories) if (m.who !== who) memories.delete(k);
    if (this.v.memory && this.v.memory.who !== who) this.set({ memory: null });
  }

  // the channel ------------------------------------------------------------------------------------------------
  open() {
    if (typeof BroadcastChannel === "undefined" || this.chan) return;
    try {
      this.chan = new BroadcastChannel(key("job"));
      this.chan.onmessage = (e: MessageEvent<Heard<I>>) => this.heard(e.data);
    } catch { this.chan = null; }
  }
  private post(m: Heard<I>) { try { this.chan?.postMessage(m); } catch { /* the other tabs ask for themselves */ } }
  private heard(m: Heard<I>) {
    if (!m || m.shelf !== this.spec.shelf || typeof m.id !== "string") return;
    if (m.id === this.id) {
      if (this.leading) return;
      this.set({ ...m.view, follower: true });
      // it ended in the asking tab: stop waiting for a turn to ask
      if (m.view.phase && !running(m.view.phase)) { this.stop(); this.set({ follower: false }); }
      return;
    }
    // a job started in another tab while this one has none under way: follow it
    if (!running(this.v.phase) && m.view.phase && running(m.view.phase)) {
      this.id = m.id;
      this.set({ ...IDLE, ...m.view, resumed: false, follower: true });
      // a moment first, so the tab that sent it takes its own lock before this one could: the tab a person pressed in
      // is the one that asks
      setTimeout(() => { if (!this.dead && this.id === m.id && running(this.v.phase)) void this.start(m.id); }, 500);
    }
  }

  // following ---------------------------------------------------------------------------------------------------
  /** stop asking here (the lock goes once the loop has ended); the job stays as it is */
  stop() {
    this.ctl?.abort();
    this.ctl = null;
    if (this.retryTimer) { clearInterval(this.retryTimer); this.retryTimer = null; }
  }

  async start(id: string) {
    this.stop();
    const ctl = new AbortController();
    this.ctl = ctl;
    await this.loop;   // the last loop lets its lock go first
    if (ctl.signal.aborted || this.dead || this.id !== id) return;
    if (hidden()) return;   // goes on when the page is in view
    if (!online()) { this.set({ offline: true, phase: "paused", retryIn: null }); return; }
    const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
    if (!locks) { await this.lead(id, ctl.signal); return; }   // every tab asks
    const name = `job:${id}`;
    let mine = false;
    try {
      await locks.request(name, { ifAvailable: true }, async (lock) => {
        if (!lock) return;
        mine = true;
        await this.lead(id, ctl.signal);
      });
    } catch { /* not granted */ }
    if (mine || ctl.signal.aborted) return;
    // another tab asks: show what it hears, and wait for a turn (it may close, or go out of view)
    this.set({ follower: true });
    try {
      await locks.request(name, { signal: ctl.signal }, async () => {
        if (ctl.signal.aborted || !running(this.v.phase)) return;   // the end was heard first
        const j = (await pending.list(this.spec.shelf).catch(() => [] as PendingJob[])).find((x) => x.id === id);
        if (!j) { this.set({ follower: false }); return; }   // it ended in the tab that asked, and its note went
        const ended = j.last?.ended;
        if (typeof ended === "string") {
          // it ended in the tab that asked with its note kept, and the lock came before the news: take the end as noted
          const stage = j.last?.stage, notKept = j.last?.notKept;
          this.set({ phase: ended as Phase, error: typeof j.last?.error === "string" ? j.last.error : null, follower: false, retryIn: null,
            stage: stage === "submit" || stage === "poll" || stage === "result" ? stage : null,
            notKept: notKept === "full" || notKept === "closed" ? notKept : null,
            ended: typeof j.last?.endedAt === "string" ? j.last.endedAt : new Date().toISOString(), noted: true });
          return;
        }
        if (ctl.signal.aborted || !running(this.v.phase)) return;
        await this.lead(id, ctl.signal);
      });
    } catch { /* aborted: out of view, offline, or it ended */ }
  }

  private lead(id: string, signal: AbortSignal): Promise<void> {
    this.leading = true;
    this.set({ follower: false });
    const p = this.ask(id, signal).finally(() => { this.leading = false; });
    this.loop = p.catch(() => undefined);
    return p;
  }

  /** ask until it ends, the signal aborts, or it is lost */
  private async ask(id: string, signal: AbortSignal): Promise<void> {
    const spec = this.spec;
    while (!signal.aborted && !this.dead) {
      let s: JobStatus;
      try {
        s = await spec.poll(id);
      } catch (e) {
        if (signal.aborted || this.dead) return;
        if (e instanceof JobGone) { await this.end("failed", e.message || this.words().gone, true, "poll"); return; }
        if (e instanceof JobRefused) { await this.end("failed", e.message, false, "poll", { status: e.status, follow: e.follow }); return; }
        if (!online()) { this.set({ offline: true, phase: "paused", retryIn: null }); return; }   // "online" starts it again
        await this.countdown(spec.retrySeconds ?? 20, signal);
        continue;
      }
      if (signal.aborted || this.dead) return;
      await this.note(id, s);
      if (s.state === "done" && s.files_ready !== false) { await this.bring(id, s); return; }
      if (s.state === "failed") { await this.end("failed", this.words().failed, true, "poll"); return; }
      if (s.state === "cancelled") { await this.end("failed", this.words().cancelled, true, "poll"); return; }
      const elapsed = (Date.now() - Date.parse(this.v.sent ?? s.created_at)) / 1000;
      if (elapsed > spec.limitSeconds) { await this.end("lost", this.words().lost, false, "poll"); return; }
      await wait((spec.pace ?? defaultPace)(elapsed), signal);
    }
  }

  private countdown(n: number, signal: AbortSignal): Promise<void> {
    this.set({ retryIn: n });
    return new Promise<void>((resolve) => {
      const done = () => { if (this.retryTimer) clearInterval(this.retryTimer); this.retryTimer = null; signal.removeEventListener("abort", done); resolve(); };
      this.retryTimer = setInterval(() => {
        const left = (this.v.retryIn ?? 1) - 1;
        if (left <= 0) { done(); return; }   // retryIn stays until the next answer, so the note does not blink
        this.set({ retryIn: left });
      }, 1000);
      signal.addEventListener("abort", done);
    });
  }

  /** one answer: shown, told to the other tabs, noted on the pending list when it moved */
  private async note(id: string, s: JobStatus) {
    const before = this.v.status;
    const moved = !before || before.state !== s.state || before.step !== s.step || before.percent !== s.percent || before.message !== s.message;
    const at = atOf(s);
    const phase: Phase = s.state === "queued" ? "queued" : s.state === "working" ? "working" : this.v.phase;
    this.set({ status: s, retryIn: null, offline: false, ...(at && s.state !== "done" ? { at, phase } : {}) }, true);
    if (!moved || !this.v.input) return;
    try { await pending.put({ id, shelf: this.spec.shelf, label: this.spec.label(this.v.input), sent: this.v.sent ?? s.created_at, input: this.v.input as Record<string, unknown>, last: lastOf(s) }); }
    catch { /* the note is for a reload; the job goes on */ }
  }

  /** bring the result here and keep it */
  private async bring(id: string, s: JobStatus) {
    const spec = this.spec, input = this.v.input as I;
    this.set({ phase: "fetching", at: "bring", status: s, error: null, refused: null, stage: null, notKept: null, memory: null }, true);
    let rec: ReturnType<JobSpec<I, R>["keep"]> | null = null;
    try {
      const r = await spec.result(id, s, input);
      rec = spec.keep(r, input, s);
      const head = await shelf(spec.shelf).put(rec);
      memories.delete(spec.shelf);
      await pending.remove(id).catch(() => undefined);
      this.set({ phase: "done", at: "done", kept: head as ShelfHead, error: null, ended: new Date().toISOString(), noted: false }, true);
    } catch (e) {
      // no room, or a browser that keeps nothing: said in the app's words (or the store's own), and in the second case
      // the record is held in memory for this reader, so the page can still show it and save it as a file. A store
      // waiting on another tab (ShelfBlocked) is neither: its own words, the note kept for bringing it again.
      const notKept = e instanceof ShelfFull ? "full" : e instanceof ShelfClosed && !(e instanceof ShelfBlocked) ? "closed" : null;
      let memory: ShelfItem<unknown> | null = null;
      if (notKept === "closed" && rec) {
        const at = new Date().toISOString();
        memory = { id: rec.id, shelf: spec.shelf, who: shelfReader(), title: rec.title, sub: rec.sub, at, opened: at, v: rec.v, meta: rec.meta, size: sizeOf(rec.body), body: rec.body };
        memories.set(spec.shelf, memory);
      } else memories.delete(spec.shelf);
      const w = spec.words ?? {};
      const words = notKept === "full" ? w.full ?? msg(e) : notKept === "closed" ? w.closed ?? msg(e) : msg(e);
      // a result that is not this input's is dropped; no room, a read that failed or a shape not known keep the note
      await this.end("failed", words, e instanceof JobWrong, "result", null, { notKept, memory });
    }
  }

  private async end(phase: Phase, error: string, drop: boolean, stage: JobStage, refused: View<I>["refused"] = null,
    more: { notKept?: View<I>["notKept"]; memory?: View<I>["memory"] } = {}) {
    const endedAt = new Date().toISOString();
    const notKept = more.notKept ?? null;
    if (drop && this.id) await pending.remove(this.id).catch(() => undefined);
    // the note kept: say in it that the job ended here, before the lock goes, so a follower does not ask again
    else if (this.id) await this.renote(this.id, { ended: phase, error, endedAt, stage, notKept });
    this.set({ phase, error, refused, stage, notKept, memory: more.memory ?? null, retryIn: null, ended: endedAt, noted: !drop }, true);
  }
  /** write the pending note again with its last state and these facts (none: the end marker goes) */
  private async renote(id: string, extra: Record<string, unknown> = {}) {
    if (!this.v.input) return;
    const last = this.v.status ? lastOf(this.v.status) : {};
    try { await pending.put({ id, shelf: this.spec.shelf, label: this.spec.label(this.v.input), sent: this.v.sent ?? new Date().toISOString(), input: this.v.input as Record<string, unknown>, last: { ...last, ...extra } }); }
    catch { /* the note is for a reload; the job is as it is */ }
  }
  /** the job before, when a new one starts: its note goes unless it is still under way here */
  private async dropEnded() {
    const was = this.id;
    if (was && !running(this.v.phase)) await pending.remove(was).catch(() => undefined);
  }

  // what useJob hands the page --------------------------------------------------------------------------------
  async run(input: I) {
    await this.dropEnded();
    this.stop();
    const sent = new Date().toISOString();
    this.id = null;
    this.set({ ...IDLE, phase: "sending", input, sent, offline: !online() });
    let s: JobStatus;
    try { s = await this.spec.submit(input); }
    catch (e) {
      this.set({ phase: "failed", error: msg(e), stage: "submit", refused: e instanceof JobRefused ? { status: e.status, follow: e.follow } : null, ended: new Date().toISOString() });
      return;
    }
    await this.begin(s, input, sent);
  }

  async adopt(s: JobStatus, input: I) {
    if (s.id !== this.id) await this.dropEnded();
    this.stop();
    this.id = null;
    this.set({ ...IDLE, phase: "queued", input, sent: s.created_at });
    await this.begin(s, input, s.created_at);
  }

  private async begin(s: JobStatus, input: I, sent: string) {
    this.id = s.id;
    const at = atOf(s) || "queued";
    this.set({ status: s, input, sent, at: at === "bring" ? "queued" : at, phase: s.state === "working" ? "working" : "queued", noted: true }, true);
    try { await pending.put({ id: s.id, shelf: this.spec.shelf, label: this.spec.label(input), sent, input: input as Record<string, unknown>, last: lastOf(s) }); }
    catch { this.set({ noted: false }); }   // followed here all the same; a reload will not find it
    void this.start(s.id);
  }

  /** on mount: a job this device started and has not finished with */
  async resume() {
    let js: PendingJob[];
    try { js = await pending.list(this.spec.shelf); } catch { return; }
    if (this.dead || !js.length || running(this.v.phase) || this.id) return;
    const j = js.sort((a, b) => (a.sent < b.sent ? 1 : -1))[0];
    const last = j.last ?? {};
    const status: JobStatus = { id: j.id, state: (last.state as JobState) ?? "queued", step: (last.step as string | null) ?? null, message: (last.message as string | null) ?? null, percent: (last.percent as number | null) ?? null, created_at: j.sent };
    this.id = j.id;
    const at = atOf(status);
    this.set({ ...IDLE, phase: phaseOfLast(last.state), status, at: at === "bring" || !at ? "queued" : at, input: j.input as I, sent: j.sent, resumed: true, noted: true });
    if (last.ended !== undefined) await this.renote(j.id);   // followed again here: it has not ended, as far as anyone knows now
    if (this.dead || this.id !== j.id) return;
    void this.start(j.id);
  }

  async again() {
    if (!this.id) return;
    const id = this.id;
    this.set({ phase: this.v.status?.state === "queued" ? "queued" : "working", error: null, refused: null, stage: null, notKept: null, memory: null, ended: null });
    await this.renote(id);   // asking again: the end written into the note goes
    void this.start(id);
  }

  async forget() {
    this.stop();
    const id = this.id;
    this.id = null;
    // the page goes back to idle first, so a run pressed while the note is still being removed is not undone by it
    memories.delete(this.spec.shelf);
    this.set({ ...IDLE });
    if (id) await pending.remove(id).catch(() => undefined);
  }

  // the page coming and going -----------------------------------------------------------------------------------
  seen() {
    if (!this.id) return;
    if (hidden()) { if (running(this.v.phase) && this.v.phase !== "fetching") this.stop(); return; }
    if (this.v.phase === "queued" || this.v.phase === "working" || this.v.phase === "paused") void this.start(this.id);
  }
  wentOnline() {
    this.set({ offline: false });
    if (this.id && this.v.phase === "paused") { this.set({ phase: this.v.status?.state === "queued" ? "queued" : "working" }); void this.start(this.id); }
  }
  wentOffline() {
    this.set({ offline: true });
    if (this.id && (this.v.phase === "queued" || this.v.phase === "working")) { this.stop(); this.set({ phase: "paused" }); }
  }

  close() {
    this.stop();
    this.dead = true;
    try { this.chan?.close(); } catch { /* gone */ }
    this.chan = null;
  }
}

/** Run a long job and follow it to the end (see the head of this file). `spec` null: nothing yet (the app is still
 *  reading its limits); a job already pending is picked up once it is given. */
export function useJob<I, R>(spec: JobSpec<I, R> | null): Job<I> {
  const [v, setV] = useState<View<I>>(IDLE as View<I>);
  const runner = useRef<Runner<I, R> | null>(null);
  const specRef = useRef(spec);
  specRef.current = spec;
  if (runner.current && spec) runner.current.spec = spec;
  const shelfName = spec?.shelf ?? null;

  useEffect(() => {
    const sp = specRef.current;
    if (!sp) return;
    const r = new Runner<I, R>(sp, setV);
    runner.current = r;
    r.open();
    void r.resume();
    const seen = () => r.seen();
    const on = () => r.wentOnline();
    const off = () => r.wentOffline();
    document.addEventListener("visibilitychange", seen);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    const offAcc = useAccount.subscribe(() => r.readerChanged());
    return () => {
      offAcc();
      document.removeEventListener("visibilitychange", seen);
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      r.close();
      if (runner.current === r) runner.current = null;
    };
  }, [shelfName]);

  const r = () => runner.current;
  return {
    ...v,
    run: async (input) => { await r()?.run(input); },
    adopt: async (s, input) => { await r()?.adopt(s, input); },
    bringAgain: async () => { await r()?.again(); },
    askAgain: async () => { await r()?.again(); },
    forget: async () => { await r()?.forget(); },
  };
}
