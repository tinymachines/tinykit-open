// A row of toggles with counts that sets a page-wide filter: All (with the total), then one pill per source that has
// something, each with its words (or a mark the app gives) and its count. A pill adds or removes its source; All
// clears them. The row scrolls sideways on a phone rather than wrapping into a wall. Chosen is marked by the ink
// border and fill, not colour alone. From an app's AccountPills; an app's sites and an app's channels want the same.
// A count sits in a box three figures wide, so a count that grows on a live page moves no pill; a row whose counts
// run longer sets the box in its own styles: .pills { --pill-n: 5ch }. All's count is `total` when the page gives it:
// how many items the list shows with nothing picked. An item in two sources is counted under both pills, so the sum
// of the pills counts it twice; the page knows its rows and passes their count. Without `total`, All is the sum, as
// before, for sources that never share an item.
import type { ReactNode } from "react";

export function Pills({ items, picked, onToggle, onClear, label, all = "All", total }: {
  items: { id: string; label: ReactNode; n: number; title?: string }[];
  picked: string[];
  onToggle: (id: string) => void;
  onClear: () => void;
  label: string;
  all?: string;
  total?: number;
}) {
  const allN = total ?? items.reduce((a, x) => a + x.n, 0);
  return (
    <div className="pills" role="group" aria-label={label} data-k="pills">
      <button type="button" className="pill" aria-pressed={picked.length === 0} onClick={onClear}>{all}<span className="n">{allN.toLocaleString("en-US")}</span></button>
      {items.filter((x) => x.n > 0 || picked.includes(x.id)).map((x) => (
        <button key={x.id} type="button" className="pill" aria-pressed={picked.includes(x.id)} title={x.title} onClick={() => onToggle(x.id)}>{x.label}<span className="n">{x.n.toLocaleString("en-US")}</span></button>
      ))}
    </div>
  );
}
