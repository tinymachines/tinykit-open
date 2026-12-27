// Say it instead of typing it: a button beside a text field that listens until the speaker stops and puts the words
// in the field (after what is there). The words show as they are heard. Where the browser cannot take dictation
// (Firefox) the button is not there.
import { useRef, useState } from "react";
import { canListen, listen } from "../lib/speech";

export function Dictate({ value, onChange, label = "Say it" }: { value: string; onChange: (v: string) => void; label?: string }) {
  const [on, setOn] = useState(false);
  const [err, setErr] = useState("");
  const stop = useRef<(() => void) | null>(null);
  if (!canListen()) return null;
  function press() {
    if (on) { stop.current?.(); return; }
    setErr(""); setOn(true);
    const before = value ? `${value.replace(/\s+$/, "")} ` : "";
    stop.current = listen((t) => onChange(before + t), (e) => { setOn(false); stop.current = null; if (e) setErr(e); });
  }
  return (
    <>
      <button type="button" className="btn quiet dictate" aria-pressed={on} onClick={press}>{on ? "Listening… tap to stop" : label}</button>
      {err && <span className="note" role="alert">{err}</span>}
    </>
  );
}
