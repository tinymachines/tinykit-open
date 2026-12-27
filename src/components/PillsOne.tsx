// One of a few, with the look of the pills. Pills sets a filter: any number
// of its sources, or all of them. This picks one: which measure a chart shows, which view a page is in. One is always
// chosen, and a press on the one that is chosen changes nothing.
//
//   <PillsOne label="Measure" value={measure} onChange={setMeasure}
//             items={[{ id: "edge", label: "Edge" }, { id: "score", label: "Score" }, { id: "cost", label: "Cost", n: 12 }]} />
//
// It is the pills' own row and the pills' own buttons (styles/base.css), so it reads as they do and scrolls sideways
// on a phone as they do; the chosen one is marked by the ink border and fill, not by colour alone. A count is shown
// where an item has one, in the pills' fixed box. For a reader it is a group named by `label`, each choice a button
// that says whether it is pressed, as the kit's Seg is.
import type { ReactNode } from "react";

export function PillsOne<T extends string>({ items, value, onChange, label }: {
  items: { id: T; label: ReactNode; n?: number; title?: string }[];
  value: T;
  onChange: (id: T) => void;
  label: string;
}) {
  return (
    <div className="pills" role="group" aria-label={label} data-k="pills-one" data-value={value}>
      {items.map((x) => (
        <button key={x.id} type="button" className="pill" aria-pressed={x.id === value} title={x.title} data-id={x.id} onClick={() => { if (x.id !== value) onChange(x.id); }}>
          {x.label}{x.n !== undefined ? <span className="n">{x.n.toLocaleString("en-US")}</span> : null}
        </button>
      ))}
    </div>
  );
}
