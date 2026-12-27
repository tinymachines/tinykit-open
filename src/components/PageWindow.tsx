// Another page shown live in a window with a short head: the page's title and a kicker, "In its own tab" (or "Go
// there" for one of this app's own), Leave when the host offers it, and the page itself in a frame, asked for only
// once `load` is true (a row of them loads one at a time). A kit app inside it is opened with ?frame=none, so it
// shows without its own header and footer (lib/embed), and the frame takes the height the page says it needs (its {
// t: "tc-h", h } message, or { t: "po-h", h }) unless `fill` keeps it to its box.
import { windowOf } from "../lib/insite";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { embedUrl } from "../lib/embed";
import { onLink } from "../lib/router";

export function PageWindow({ src, title, kicker, load = true, kit = true, fill = false, onLeave, head }: {
  src: string; title: string; kicker?: ReactNode;
  load?: boolean;
  /** the page is a kit app: open it without its own frame */
  kit?: boolean;
  /** keep the frame to its box (a window in a fixed view), rather than growing to the page's height */
  fill?: boolean;
  onLeave?: () => void;
  head?: ReactNode;
}) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [h, setH] = useState<number | null>(null);
  // lib/insite: a page of this site, another site's, or (an address a browser would read another way than it is
  // written) nothing: no frame and no link are made of that
  const what = windowOf(src), own = what === "own";
  useEffect(() => {
    const heard = (e: MessageEvent) => {
      if (e.source !== ref.current?.contentWindow) return;
      const d = e.data as { t?: string; h?: number } | null;
      if ((d?.t === "tc-h" || d?.t === "po-h") && typeof d.h === "number" && d.h > 0) setH(Math.ceil(d.h));
    };
    addEventListener("message", heard);
    return () => removeEventListener("message", heard);
  }, []);
  const url = kit ? embedUrl(src) : src;
  return (
    <section className={`page-window${fill ? " fill" : ""}`} data-k="page-window">
      <div className="page-window-head">
        {kicker ? <p className="kicker">{kicker}</p> : null}
        <h3>{title}</h3>
        <p className="controls">
          {own ? <a className="btn quiet" href={src} onClick={onLink}>Go there</a> : what === "other" ? <a className="btn quiet" href={src} target="_blank" rel="noopener">In its own tab</a> : null}
          {onLeave ? <button type="button" className="btn quiet" onClick={onLeave} data-k="leave">Leave</button> : null}
          {head}
        </p>
      </div>
      <iframe ref={ref} className="page-window-frame" src={load && what !== "none" ? url : undefined} title={title} loading="lazy" style={!fill && h ? { height: `${h}px` } : undefined}
        referrerPolicy="strict-origin-when-cross-origin" allow="geolocation; camera; microphone; accelerometer; gyroscope; magnetometer; clipboard-write; fullscreen" />
    </section>
  );
}
