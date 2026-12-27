// What a page over an API shows while its data is on the way ("Looking for the postings.", a status line) or when it
// could not be read ("Could not read the postings: <why>.", an alert in the offline notice's look). `what` is the
// thing named as a reader would say it; `err` is an Error or the words of one, carried on after the colon (lib/words
// carryOn: no closing full stop, a common first word lowered, a name kept). `verb` names what was being done when it
// was not a read ("search" says "Could not search the channels: ..."); `lead` replaces the whole lead before the
// colon. From an app's own; the verb, lead and capitals from its OSINT page. While it waits, the line carries the
// kit's small weave (BusyLine's look) after 180 ms, so every app's first reads show the wait the same way (first
// reads quiet, as BusyLine); the words are as they were.
import { carryOn } from "../lib/words";
import { useDelayed } from "../hooks/useDelayed";
import { useCopy } from "../lib/copy";

export function Waiting({ err, what, verb = "read", lead }: {
  err: Error | string | null | undefined; what: string;
  /** "read" (the default), "search", "save" ...: "Could not <verb> <what>: <why>." */
  verb?: string;
  /** the whole lead before the colon, in place of "Could not <verb> <what>" */
  lead?: string;
}) {
  const t = useCopy();
  const shown = useDelayed(!err);
  if (err) {
    const why = carryOn(err);
    // the kit's own verb has its own words; an app's verb is the app's English, carried into the sentence
    const said = lead != null ? t("kit.wait.failedLead", { lead, why }) : verb === "read" ? t("kit.wait.failedRead", { what, why }) : t("kit.wait.failed", { verb, what, why });
    return <p className="offline" role="alert">{said}</p>;
  }
  return <p className="note busy-line" role="status">{shown && <span className="weave small" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</span>}{t("kit.wait.looking", { what })}</p>;
}
