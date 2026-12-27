// Read the page aloud: one press reads the main content a block at a time, marking the block being read and keeping
// it in view; Pause, Go on and Stop while it reads, and how fast. For a reader with low vision. `of` names what to read
// (a selector; the page's <main> by default).
import { useCopy } from "../lib/copy";
import { useEffect, useState } from "react";
import { blocksOf, canSpeak, pauseSpeaking, resumeSpeaking, setSpeechRate, speak, speechRate, stopSpeaking, useReading } from "../lib/speech";

const SPEEDS: [number, string][] = [[0.8, "kit.read.slower"], [1, "kit.read.usual"], [1.25, "kit.read.faster"]];

export function ReadAloud({ of = "main", label }: { of?: string; label?: string }) {
  const t = useCopy();
  const r = useReading();
  const [rate, setRate] = useState(speechRate);
  const [err, setErr] = useState("");
  useEffect(() => () => { stopSpeaking(); document.querySelectorAll(".tc-reading").forEach((e) => e.classList.remove("tc-reading")); }, []);
  if (!canSpeak()) return <p className="note">{t("kit.read.cannot")}</p>;

  function start() {
    setErr("");
    const root = document.querySelector(of);
    const blocks = root ? blocksOf(root) : [];
    if (!blocks.length) { setErr(t("kit.read.nothing")); return; }
    let last: HTMLElement | null = null;
    speak(blocks.map((b) => b.innerText), (i) => {
      last?.classList.remove("tc-reading");
      last = i >= 0 ? blocks[i] : null;
      if (last) { last.classList.add("tc-reading"); last.scrollIntoView({ block: "center", behavior: "smooth" }); }
    });
  }
  function speed(v: number) { setRate(v); setSpeechRate(v); }

  return (
    <div className="read-aloud controls no-read" role="group" aria-label={t("kit.read.group")}>
      {r.state === "idle" ? <button type="button" className="btn" onClick={start}>{label ?? t("kit.read.label")}</button> : (
        <>
          {r.state === "speaking" ? <button type="button" className="btn" onClick={pauseSpeaking}>{t("kit.read.pause")}</button> : <button type="button" className="btn" onClick={resumeSpeaking}>{t("kit.read.goOn")}</button>}
          <button type="button" className="btn quiet" onClick={() => { stopSpeaking(); document.querySelectorAll(".tc-reading").forEach((e) => e.classList.remove("tc-reading")); }}>{t("kit.read.stop")}</button>
          <span className="note" role="status">Reading {r.at + 1} of {r.of}</span>
        </>
      )}
      <span className="seg" role="group" aria-label={t("kit.read.howFast")}>
        {SPEEDS.map(([v, l]) => <button key={v} type="button" aria-pressed={rate === v} onClick={() => speed(v)}>{t(l)}</button>)}
      </span>
      {err && <span className="note" role="alert">{err}</span>}
    </div>
  );
}
