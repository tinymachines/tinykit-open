// The busy portal: an app's one loading state. While a new view loads, the previous one stays on screen, blurred,
// faded and inert, under a cover with a card in its centre saying what is being read, so the reader keeps their place
// and a stale number can be neither mistaken for the new one nor tapped. When there is nothing on screen yet, the
// same cover and card stand over the pane (BusyFace). From an app widget zoo, which learned its rules the hard way:
//  - delayed 180 ms, so a quick load never flashes it;
//  - it follows `busy` and nothing else, so it always settles when the caller's load does
//    (success, failure or offline alike) and cannot leave the page stuck inert;
// - never a second spinner drawn into the content: that blanks the view being read. The face is an app "weave", nine
// cells lighting on a diagonal; still under reduced motion.
import { useEffect, useRef } from "react";
import { useDelayed } from "../hooks/useDelayed";
import { hold } from "../lib/hold";

/** While a cover is up, the page under it is held still: no scroll, no press (lib/hold); the header and footer stay. */
function useHeld(on: boolean) {
  useEffect(() => { if (on) return hold(() => [document.querySelector(".tc-head"), document.querySelector(".tc-foot"), document.getElementById("tc-menu")]); }, [on]);
}

function Weave() {
  return <span className="weave" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</span>;
}

/** A first load, when there is no view to hold yet: the same cover and card over the content pane. */
export function BusyFace({ label, id }: { label: string; id?: string }) {
  const shown = useDelayed(true);
  useHeld(shown);
  return <div role="status" id={id}>{shown && <div className="busy-cover"><div className="busy-face"><Weave />{label}</div></div>}</div>;
}

// While loading, a cover spans the whole content pane (between the header and the footer, which stay
// usable), takes every click and tap, blurs what is under it, and centres the card. A failed load
// (`failed`) holds the view the same way but covers only that view, with its message centred over it,
// so the controls that retry (a filter, Previous and Next) stay in reach.
export function BusyPortal({ busy, label, failed, children }: { busy: boolean; label: string; failed?: string; children: React.ReactNode }) {
  const delayed = useDelayed(busy);
  // A view already held (a failed load) stays held through the retry: the delay is only for
  // starting from a live view, so a retry never un-freezes the stale view for a moment.
  const wasHeld = useRef(false);
  const loading = delayed || (busy && wasHeld.current);
  const held = loading || !!failed;
  wasHeld.current = held;
  useHeld(loading);
  return (
    <div className={`busy-wrap${held ? " busy-held" : ""}`}>
      {/* aria-busy on the content alone, and the status always mounted outside it: a live region
          that appears with its text already in, or sits inside a busy region, is often not read */}
      <div className="busy-content" inert={held} aria-busy={loading}>{children}</div>
      <div role="status">{loading && <div className="busy-cover"><div className="busy-face"><Weave />{label}</div></div>}</div>
      {!loading && failed && <div className="busy-cover local" role="alert"><div className="busy-face failed">{failed}</div></div>}
    </div>
  );
}
