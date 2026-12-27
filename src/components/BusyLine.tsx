// A part of a page still loading while the rest is up: the kit's weave, small, beside a line saying what is being
// read, in the place the part will fill. A whole page loading is BusyPortal's cover; this is for one sheet among
// others, where a cover would hide what is already there. Shown after 180 ms (hooks/useDelayed), so a quick answer
// never flashes it. From an app.
//   {loading ? <BusyLine label="Reading your messages" /> : <Messages />}
// `group`: several lines waiting on one read name the same group,
// and only the first of them on the page shows; the others stand empty, so one read draws one weave.
import { useEffect, useId, useSyncExternalStore } from "react";
import { useDelayed } from "../hooks/useDelayed";

const groups = new Map<string, string[]>();
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const first = (g: string) => groups.get(g)?.[0] ?? null;

export function BusyLine({ label, id, group }: { label: string; id?: string; group?: string }) {
  const me = useId();
  useEffect(() => {
    if (!group) return;
    groups.set(group, [...(groups.get(group) ?? []), me]);
    emit();
    return () => { const left = (groups.get(group) ?? []).filter((x) => x !== me); if (left.length) groups.set(group, left); else groups.delete(group); emit(); };
  }, [group, me]);
  const lead = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => (group ? first(group) : null), () => null);
  const shown = useDelayed(true);
  if (group && lead !== null && lead !== me) return null;
  return (
    <p className="note busy-line" role="status" id={id}>
      {shown && <><span className="weave small" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</span>{label}</>}
    </p>
  );
}
