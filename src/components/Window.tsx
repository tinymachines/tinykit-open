// A choice of one among a few, as the kit's segmented control (.seg): how far back a page looks (Today, 7, 30, 90
// days), how a list is sorted, which bucket a timeline counts by. With `param` the choice is kept in the address
// (lib/router withQuery, replacing the entry), so a reload or a shared link opens on it; the page reads it back with
// lib/choice `chosen(param, choices, fallback)`. From traffic; an app's sort, show and bucket rows are the same
// thing.
import { navigate, withQuery } from "../lib/router";
import type { Choice } from "../lib/choice";


export function Window<V extends string | number>({ choices, value, onChange, label, param }: {
  choices: Choice<V>[];
  value: V;
  onChange: (v: V) => void;
  /** what is being chosen, said by a screen reader: "How far back" */
  label: string;
  /** the address's key for it ("days"), to keep the choice in the address */
  param?: string;
}) {
  const pick = (v: V) => {
    if (param) navigate(withQuery({ [param]: String(v) }), { replace: true, scroll: false });
    onChange(v);
  };
  return (
    <div className="seg window" role="group" aria-label={label}>
      {choices.map((c) => <button key={String(c.value)} type="button" aria-pressed={c.value === value} onClick={() => pick(c.value)}>{c.label}</button>)}
    </div>
  );
}
