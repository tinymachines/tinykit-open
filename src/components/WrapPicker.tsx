// The reader's pick of a wrap (lib/wrap): the app's wraps by name, and the kit's own. Kept in this browser under the
// app's prefix (`slot`, "wrap" unless the page keeps its own); a page reads the same pick with useWrap().
import { KIT, useWrapPick, type Wrap } from "../lib/wrap";

export function WrapPicker({ wraps, fallback, slot = "wrap", label = "The look", kitName = "The kit's own" }: {
  wraps: Wrap[]; fallback: string; slot?: string; label?: string; kitName?: string;
}) {
  const [id, pick] = useWrapPick(fallback, slot);
  const known = wraps.some((w) => w.id === id) ? id : KIT;
  return (
    <div className="seg" role="group" aria-label={label} data-wrap-pick={slot}>
      {[...wraps, { id: KIT, name: kitName }].map((w) => (
        <button key={w.id} type="button" aria-pressed={known === w.id} onClick={() => pick(w.id)}>{w.name}</button>
      ))}
    </div>
  );
}
