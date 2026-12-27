// How much of something there is, against where it should be: a bar from `min` to `max`, filled to `value`, with
// marks (a threshold, a baseline, a trigger) as thin rules with their words under them. role="meter", its value said
// in words (`valueText`, else the number). `Progress` is how far a job has got, a bare bar (role="progressbar") where
// components/JobProgress would be too much. From an app (the structure score against its threshold), an app (a level
// against its baseline and trigger) and an app's three progress bars.
export function Meter({ value, min = 0, max = 1, marks = [], label, valueText, tone = "brand" }: {
  value: number; min?: number; max?: number;
  marks?: { at: number; label: string }[];
  /** what is measured, said by a screen reader: "The guitar's level" */
  label: string;
  valueText?: string;
  tone?: "brand" | "alert" | "teal";
}) {
  const at = (v: number) => `${(Math.min(1, Math.max(0, (v - min) / (max - min || 1))) * 100).toFixed(1)}%`;
  return (
    <div className={`meter ${tone}${marks.length ? " marked" : ""}`} role="meter" aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={valueText}>
      <span className="meter-fill" style={{ width: at(value) }} />
      {marks.map((m) => <span key={m.label} className="meter-mark" style={{ left: at(m.at) }}><span>{m.label}</span></span>)}
    </div>
  );
}

export function Progress({ percent, label }: { percent: number; label: string }) {
  const p = Math.min(100, Math.max(0, percent));
  return (
    <div className="progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(p)}>
      <span style={{ width: `${p}%` }} />
    </div>
  );
}
