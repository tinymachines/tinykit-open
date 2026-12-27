// A press that CHANGES something (send, delete, approve, make). Its call goes through lib/io with a label, so the
// kit's busy cover says what is happening; the button itself keeps its words (a "Sending" on it as well would say it
// twice), is dimmed and busy while the call is out, and then says what came of it beside itself, in a line that stays
// until the next press: a page that polls redraws around it and the line outlasts the polls. An app's OrderButton,
// brought into the kit.
//
// A press that ADDS to what is being read (Show more, a newer window) is a WorkButton, its call io(..., { quiet: true }).
import { usePress } from "../lib/press";
import { PressResult } from "./PressResult";

export interface PressButtonProps {
  /** the button's words, the same before, during and after: "Approve" */
  label: string;
  /** the change; its call is io() with a label, so the cover says it */
  onPress: () => Promise<unknown>;
  /** the line when it is done: a string, or made from what the call returned; "" shows nothing. Default: "Done." */
  done?: string | ((result: unknown) => string);
  /** held off for another reason */
  disabled?: boolean;
  /** the form's submit button: the browser checks the form's fields first. The form's onSubmit should only preventDefault. */
  submit?: boolean;
  /** how long the result line stays, in ms. Default 0: until the next press */
  resultFor?: number;
  quiet?: boolean;
  /** a change that loses something: the warning colour (.btn.danger). For what cannot be undone, tc-hold. */
  danger?: boolean;
  className?: string;
}

export function PressButton({ label, onPress, done = "Done.", resultFor = 0, quiet, danger, className, disabled, submit }: PressButtonProps) {
  const { busy, result, press } = usePress(onPress, done, resultFor);
  return (
    <span className="work press">
      <button type={submit ? "submit" : "button"} className={`btn${quiet ? " quiet" : ""}${danger ? " danger" : ""}${className ? ` ${className}` : ""}`}
        disabled={busy || disabled} aria-busy={busy || undefined}
        onClick={(e) => {
          if (submit) { e.preventDefault(); const f = e.currentTarget.form; if (f && !f.reportValidity()) return; }
          void press();
        }}>
        {label}
      </button>
      <PressResult result={result} />
    </span>
  );
}
