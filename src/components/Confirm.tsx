// The question before a press that does something that cannot be taken back or costs something (sending a job,
// sharing, deleting): a sheet in place of the form, its heading taking the focus, the words of what will happen, then
// the yes (the caller's words: "Yes, get it", "Yes, delete it") and Not now, which puts the form back; Escape is Not
// now. The yes stays pressed-off while its promise is out. tc-hold (hold to confirm) is for a press done often; this
// is for one that wants reading first. From an app's OSINT tools.
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

export function Confirm({ title, text, yes = "Yes", no = "Not now", onYes, onNo, disabled = false }: {
  title: string; text: string; yes?: string; no?: string; onYes: () => Promise<unknown> | void; onNo: () => void; disabled?: boolean;
}) {
  const head = useRef<HTMLHeadingElement>(null);
  const [out, setOut] = useState(false);
  useEffect(() => { head.current?.focus(); }, []);
  const go = () => { if (out) return; setOut(true); void Promise.resolve(onYes()).finally(() => setOut(false)); };
  const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); onNo(); } };
  return (
    <section className="sheet confirm" role="group" aria-labelledby="tc-confirm-h" onKeyDown={key} data-k="confirm">
      <h3 id="tc-confirm-h" ref={head} tabIndex={-1}>{title}</h3>
      <p>{text}</p>
      <p className="controls big">
        <button type="button" className="btn" onClick={go} disabled={disabled || out} aria-busy={out || undefined}>{yes}</button>
        <button type="button" className="btn quiet" onClick={onNo}>{no}</button>
      </p>
    </section>
  );
}
