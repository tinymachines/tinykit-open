// The busy cover for lib/io: while a call the reader waits on has been out for 300 ms, the same cover and card as the
// busy portal (BusyFace) over the content pane, saying what is being read (the oldest call's label, "and 2 more" when
// there are several), with the page under it held still (lib/hold; the header and footer stay usable, so a stuck
// page can always be left). Drawn by the header (components/SiteHeader) in every app, into the body.
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useIo } from "../lib/io";
import { useDelayed } from "../hooks/useDelayed";
import { hold } from "../lib/hold";

export function IoCover() {
  const { busy, label, hint, count, progress } = useIo();
  // labels are written bare across the fleet; the cover adds the ellipsis
  const said = /[.…!?:]$/.test(label) ? label : `${label}…`;
  const shown = useDelayed(busy, 300);
  useEffect(() => {
    if (!shown) return;
    return hold(() => [document.querySelector(".tc-head"), document.querySelector(".tc-foot"), document.getElementById("tc-menu")]);
  }, [shown]);
  return createPortal(
    <div role="status" className="io-status">
      {shown && <div className="busy-cover io-cover"><div className="busy-face"><span className="weave" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <i key={i} />)}</span>
        {said}
        {hint ? <small className="io-hint">{hint}</small> : null}
        {progress != null ? <span className="io-progress"><progress max={1} value={progress} aria-label={said} /><small>{Math.round(progress * 100)}%</small></span> : null}
        {count > 1 ? <small className="io-more">and {count - 1} more</small> : null}</div></div>}
    </div>,
    document.body,
  );
}
