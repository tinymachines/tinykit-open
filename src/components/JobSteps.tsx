// A job's steps as fields say them: each step's words and its state (done, now, not yet, stopped here), a line under
// a step where there is one, and a line out of sight that tells a screen reader when the step under way changes.
// Read-only: it follows no job of its own. A job this site runs and follows itself is JobProgress (with lib/job),
// whose look this has.
//
//   <JobSteps label="Tonight's run" steps={[{ label: "Fetch", state: "done", line: "12 files" }, { label: "Check", state: "now" }]} />
import { useEffect, useState } from "react";
import { useCopy } from "../lib/copy";

export type JobStepState = "done" | "now" | "todo" | "stopped";
const GLYPH: Record<JobStepState, string> = { done: "●", now: "◉", todo: "○", stopped: "✕" };

/** a state as the data gives it: one it does not know is not yet */
const stateOf = (s: string): JobStepState => (Object.prototype.hasOwnProperty.call(GLYPH, s) ? (s as JobStepState) : "todo");

export function JobSteps({ label, steps: given }: {
  /** what the steps are of */
  label: string;
  steps: { label: string; state: JobStepState; line?: string }[];
}) {
  const t = useCopy(), steps = given.map((s) => ({ ...s, state: stateOf(s.state) }));
  const at = steps.find((s) => s.state === "stopped") ?? steps.find((s) => s.state === "now");
  const said = at ? `${at.label}: ${t(`kit.jobSteps.${at.state}`)}` : steps.length && steps.every((s) => s.state === "done") ? t("kit.jobSteps.all") : "";
  // there and empty at first, so that a reader of the screen hears a change and not the page's own first words
  const [first] = useState(said), [moved, setMoved] = useState(false);
  useEffect(() => { if (said !== first) setMoved(true); }, [said, first]);
  return (
    <div className="tc-jobsteps" data-k="job-steps">
      <ol className="job-steps" aria-label={label}>
        {steps.map((s, i) => (
          <li key={i} className={s.state} data-state={s.state} aria-current={s.state === "now" ? "step" : undefined}>
            <span className="g" aria-hidden="true">{GLYPH[s.state]}</span>
            <span>{s.label}<span className="sr-only">{`, ${t(`kit.jobSteps.${s.state}`)}`}</span>{s.line ? <small>{s.line}</small> : null}</span>
          </li>
        ))}
      </ol>
      <p className="sr-only" role="status">{moved ? said : ""}</p>
    </div>
  );
}
