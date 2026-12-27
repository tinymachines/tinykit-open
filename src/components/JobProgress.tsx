// A long job, step by step (lib/job's useJob): the app's steps in order, each with a glyph and its state in words (done,
// now, not yet, stopped here), the one under way marked aria-current="step" (done, the last step keeps it, so the walk
// ends on Done); what the service says, quoted; how long it has run; and one live line that changes only when the step,
// the phase or the kind of note does ("Now: Getting the captions.", then "Done: kept on this device.", or the error as
// an alert). The live line is there, empty, from the start and takes its words a moment later, since many screen
// readers do not speak what a live region holds as it is inserted. The note (offline, lost touch, another tab,
// picked up again) shows as it is, counting down each second. After an end that is not done, `followUp` is a line under
// the error (what the app found out after it, said as a status). The live line speaks it once, in words with no numbers in
// them ("Lost touch with the service.", "Picked up again."), out of sight, with the step it came in on, and lets it go
// at the next step, so a screen reader hears it once and never a stale count. Nothing on it moves: no spinner, no pulse, no transition,
// and never an indeterminate bar, so there is nothing to turn off for a reader who asks for less motion. A bar shows
// only when the service gives a percent that means something (`granular`).
//
//   <JobProgress label="Getting the transcript of video oqwZrLHgpsY" steps={STEPS} at={job.at} phase={job.phase}
//     said={job.status?.message} sent={job.sent!} ended={job.ended} error={job.error} note={jobNote(job)}>
//     {job.phase === "done" && <a className="btn" href=...>Read it now</a>}
//   </JobProgress>
import { useEffect, useId, useRef, useState } from "react";
import { clock, isoDuration } from "../lib/clock";
import { running, type Phase } from "../lib/job";

export interface JobStep { id: string; label: string }

type StepState = "done" | "now" | "todo" | "stopped";
const GLYPH: Record<StepState, string> = { done: "●", now: "◉", todo: "○", stopped: "✕" };
const WORD: Record<StepState, string> = { done: "done", now: "now", todo: "not yet", stopped: "stopped here" };

/** A note as the live line says it: its sentences with no digit in them, or, when every one has a number, its words
 *  before the first number, cut back to a colon, comma or word ("Picked up again: sent 3 seconds ago" says "Picked up
 *  again."). Never a number, so it stays the same while the note counts. */
function noteSaid(note: string): string {
  const plain = note.split(/(?<=[.!?])\s+/).filter((x) => x && !/\d/.test(x));
  if (plain.length) return plain.join(" ");
  let head = note.split(/\d/)[0];
  const cut = Math.max(head.lastIndexOf(":"), head.lastIndexOf(","));
  head = (cut > 0 ? head.slice(0, cut) : head).trim().replace(/\s+\S*$/, (w) => (cut > 0 ? w : "")).replace(/[\s:;,.]+$/, "");
  return head ? `${head}.` : "";
}

/** seconds between two moments, or to now */
const secs = (from: string, to?: string | null) => Math.max(0, Math.floor(((to ? Date.parse(to) : Date.now()) - Date.parse(from)) / 1000));

export function JobProgress(p: {
  /** the heading: "Getting the transcript of video oqwZrLHgpsY" */
  label: string;
  /** the app's words, in order; ids as lib/job's `at` gives them ("sent", "queued", the service's steps, "bring", "done") */
  steps: JobStep[];
  /** the step under way, or the last reached */
  at: string;
  phase: Phase;
  /** a bar only when granular and a number */
  percent?: number | null; granular?: boolean;
  /** the source's own message, shown after `saidBy` while it runs */
  said?: string | null;
  /** default "The service says:" */
  saidBy?: string;
  /** ISO, for "Running for" and "Done in" */
  sent: string; ended?: string | null;
  /** the app's words, an alert */
  error?: string | null;
  /** a line after the error once it has ended badly, which may change after (an app's "Found a job started 3 seconds
   *  after yours ..." once it looked): a status line, there and empty from the end, so what comes later is spoken */
  followUp?: string | null;
  /** "Picked up again: ..." / "Another tab is following ..." (lib/job's jobNote) */
  note?: string | null;
  /** the live line when done; default "Done: kept on this device." */
  doneText?: string;
  /** end-state buttons */
  children?: React.ReactNode;
  headingLevel?: 2 | 3;
  /** move the focus to the heading when it first shows (a job just sent) */
  focus?: boolean;
}) {
  const id = useId();
  const H = (p.headingLevel === 3 ? "h3" : "h2") as "h2" | "h3";
  const head = useRef<HTMLHeadingElement>(null);
  const failed = p.phase === "failed" || p.phase === "lost";
  const done = p.phase === "done";

  // the step under way: a step the app did not name keeps the last one it did
  const lastIdx = useRef(0);
  const found = p.steps.findIndex((s) => s.id === p.at);
  if (found >= 0) lastIdx.current = found;
  const cur = done ? p.steps.length - 1 : lastIdx.current;
  const stateOf = (i: number): StepState => (done || i < cur ? "done" : i > cur ? "todo" : failed ? "stopped" : "now");
  // the step marked current: the one under way, or the last once it is done (its glyph and word stay done)
  const isCur = (i: number) => i === cur && !failed;

  // how long it has run, each second while it runs and the page is in view; never live
  const [, tick] = useState(0);
  const ended = p.ended ?? null;
  useEffect(() => {
    if (ended || !running(p.phase)) return;
    let t: ReturnType<typeof setInterval> | null = null;
    const go = () => { if (t) clearInterval(t); t = document.visibilityState === "visible" ? setInterval(() => tick((n) => n + 1), 1000) : null; };
    go();
    document.addEventListener("visibilitychange", go);
    return () => { if (t) clearInterval(t); document.removeEventListener("visibilitychange", go); };
  }, [ended, p.phase]);
  const took = secs(p.sent, ended);

  useEffect(() => { if (p.focus) head.current?.focus(); }, [p.focus]);

  // the live line: "Now: <step>.", changed only when the step, the phase or the kind of note changes. The note goes on
  // it out of sight, numbers taken out (so a countdown or a time ago never changes it), only with the step it came in on.
  const step = p.steps[cur]?.label ?? "";
  const kind = p.note && running(p.phase) ? noteSaid(p.note) : "";
  // mounted empty, filled a moment later, so the first words are spoken
  const [ready, setReady] = useState(false);
  useEffect(() => { const t = setTimeout(() => setReady(true), 100); return () => clearTimeout(t); }, []);
  // the note rides the step the live line first says it with: until the line speaks (ready), it follows the step, so a
  // step that moves on before then (a job picked up again just before its next step) does not take the note with it
  // unsaid. The cause of the zoo check's "picked up again" line failing first time on v0.3.249.
  const heard = useRef({ kind: "", step: "", said: false });
  if (heard.current.kind !== kind || (!heard.current.said && ready)) heard.current = { kind, step, said: ready };
  else if (!heard.current.said) heard.current.step = step;
  const extra = kind && heard.current.step === step ? kind : "";
  const live = done ? (p.doneText ?? "Done: kept on this device.") : failed ? "" : `Now: ${step}.`;
  const said = p.said && running(p.phase) && p.phase !== "fetching" ? (p.said.length > 200 ? `${p.said.slice(0, 199)}…` : p.said) : null;
  const bar = p.granular && typeof p.percent === "number" && Number.isFinite(p.percent) && running(p.phase);

  return (
    <section className="job panel" aria-labelledby={`${id}-h`}>
      <H id={`${id}-h`} ref={head} tabIndex={-1}>{p.label}</H>
      <ol className="job-steps">
        {p.steps.map((s, i) => {
          const st = stateOf(i);
          return (
            <li key={s.id} className={st} aria-current={isCur(i) ? "step" : undefined}>
              <span className="g" aria-hidden="true">{GLYPH[st]}</span>
              <span>{s.label}</span>
              <span className="sr-only">{`, ${WORD[st]}`}</span>
            </li>
          );
        })}
      </ol>
      {bar && <progress max={100} value={Math.max(0, Math.min(100, p.percent!))} aria-valuetext={`${Math.round(p.percent!)} percent`} aria-labelledby={`${id}-h`} />}
      {said && <p className="note job-said">{p.saidBy ?? "The service says:"} {said}</p>}
      <p className="note job-time">{running(p.phase) ? "Running for " : done ? "Done in " : "Stopped after "}<time dateTime={isoDuration(took)}>{clock(took)}</time></p>
      {p.note && <p className="note job-note">{p.note}</p>}
      {/* the status line is always there (empty when stopped), so it is in place before it speaks; the alert only with words */}
      <p className="job-live" role="status">{ready ? live : ""}{ready && extra && !done && !failed ? <span className="sr-only">{` ${extra}`}</span> : null}</p>
      {failed && p.error && <p className="offline job-live" role="alert">{p.error}</p>}
      {failed && p.followUp !== undefined && <p className="note job-after" role="status">{p.followUp ?? ""}</p>}
      {p.children && <div className="controls job-acts">{p.children}</div>}
    </section>
  );
}
