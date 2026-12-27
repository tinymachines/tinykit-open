// The agreement before the first time something of the reader's is sent to a model: who reads it (Claude, a model
// made by Anthropic, named on purpose: the one place a reader reads it), what is sent and what comes back, that
// Anthropic does not train its models on what is sent through its API, that nothing is sent until they agree, and how
// often they are asked; then the go button and Not now. The caller shows it only until it is agreed, and keeps the
// agreement. From an app's Agree (its readers, once a book).
//   <Agree name="Ask" sends="your question and the page you are on are sent to Anthropic's API" back="the answer comes back here"
//          once="you are asked once on this device" onAgree={...} onNotNow={...} />
import { useState } from "react";

export function Agree({ name, sends, back, once = "you are asked once", go = "Agree", head = "Before the first time.", onAgree, onNotNow }: {
  /** what reads it, as a sentence begins with it: "Ask", "The copy editor" */
  name: string;
  /** what is sent, as a clause: "your question and the page are sent to Anthropic's API" */
  sends: string;
  /** what comes back, as a clause: "the answer comes back here" */
  back: string;
  once?: string; go?: string; head?: string;
  onAgree: () => Promise<void> | void;
  onNotNow: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const agree = async () => { if (busy) return; setBusy(true); try { await onAgree(); } finally { setBusy(false); } };
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return (
    <div className="agree" data-k="agree">
      <p><b>{head}</b> {name} is Claude, a model made by Anthropic. {cap(sends)}, and {back}. Anthropic does not use what is sent through its API to train its models. Nothing is sent until you agree, and {once}.</p>
      <p className="controls">
        <button className="btn" type="button" disabled={busy} aria-busy={busy || undefined} onClick={() => void agree()}>{go}</button>
        <button className="btn quiet" type="button" disabled={busy} onClick={onNotNow}>Not now</button>
      </p>
    </div>
  );
}
