// The reader's detail level (lib/detail) as a control and as a switch in a page. DetailControl is a two-way segmented
// control in the app's words, small enough for the header's slot (frame.header.after); ByDetail shows one of two
// things by the level. From an app's beta (ZoomControl, Cap).
import type { ReactNode } from "react";
import { useDetail } from "../lib/detail";

export function DetailControl({ plain = "Plain", deep = "Deep", label = "How much detail" }: { plain?: string; deep?: string; label?: string }) {
  const [d, set] = useDetail();
  return (
    <div className="seg detail-seg" role="group" aria-label={label} data-k="detail">
      <button type="button" aria-pressed={d === "plain"} onClick={() => set("plain")}>{plain}</button>
      <button type="button" aria-pressed={d === "deep"} onClick={() => set("deep")}>{deep}</button>
    </div>
  );
}

export function ByDetail({ plain, deep }: { plain: ReactNode; deep: ReactNode }) {
  const [d] = useDetail();
  return <>{d === "deep" ? deep : plain}</>;
}
