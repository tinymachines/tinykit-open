// A button that does one thing that takes a moment, and shows it: pressed, it disables itself and says what it is
// doing; when the work ends it is a button again and says what came of it, next to itself, for a few seconds or until
// the next press. A failure is said the same way, in the warning colour. The whole state is in the markup (disabled,
// aria-busy, a status line), so a screen reader hears it and a check can read it.
//
// With lib/io: a press that ADDS to what the reader is reading (Show more, a newer window) is a WorkButton, its call
// io(..., { quiet: true }), so the reading is not stopped by a cover. A press that CHANGES something (send, delete,
// approve, make) is a PressButton and its call io() with a label: the kit's busy cover says it, and a WorkButton's
// working words there would say it twice.
import { usePress } from "../lib/press";
import { PressResult } from "./PressResult";

export interface WorkButtonProps {
  /** the button's text at rest: "Save" */
  label: string;
  /** its text while the work runs: "Saving" */
  working: string;
  /** the work; what it resolves to is shown through `done` */
  onPress: () => Promise<unknown>;
  /** the line shown when the work ends well: a string, or made from what the work returned; "" shows nothing (the
   *  page itself changes, or says it elsewhere). Default: "Done." */
  done?: string | ((result: unknown) => string);
  /** held off for another reason (another press on the page is running) */
  disabled?: boolean;
  /** the form's submit button: Enter in the form presses it, and the browser checks the form's fields (required,
   *  pattern, type) before the work starts. The form's own onSubmit should only preventDefault. */
  submit?: boolean;
  /** how long the result line stays, in ms; 0 keeps it until the next press. Default 4000 */
  resultFor?: number;
  quiet?: boolean;
  /** the tinted fill: an everyday action, beside an ink one or an outline */
  solid?: boolean;
  className?: string;
}

export function WorkButton({ label, working, onPress, done = "Done.", resultFor = 4000, quiet, solid, className, disabled, submit }: WorkButtonProps) {
  const { busy, result, press } = usePress(onPress, done, resultFor);

  return (
    <span className="work">
      <button type={submit ? "submit" : "button"} className={`btn${quiet ? " quiet" : solid ? " solid" : ""}${className ? ` ${className}` : ""}`} disabled={busy || disabled} aria-busy={busy || undefined}
        onClick={(e) => {
          // a submit button is clicked by Enter too (the form's implicit submission); the fields are checked first
          if (submit) { e.preventDefault(); const f = e.currentTarget.form; if (f && !f.reportValidity()) return; }
          void press();
        }}>
        {busy ? working : label}
      </button>
      <PressResult result={result} />
    </span>
  );
}
