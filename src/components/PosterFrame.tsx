// Another page shown in a frame that is a poster until pressed: a tag, a lead line and a line under it on the ink,
// and a button; pressed, the page itself loads in the frame at its shape, with Turn off to put the poster back. A
// frame the other site refuses (`blocked`) says why and links out instead. So a page with several such frames loads
// none of them until a reader asks. From an app's beta; tinykit's extensions and world's rooms do the same.
import { useState, type ReactNode } from "react";

export function PosterFrame({ src, title, tag, lead, line, button, off = "Turn off", blocked, ratio = "4 / 3", note }: {
  src: string; title: string; tag: string; lead: string; line: string; button: string; off?: string;
  blocked?: { reason: string; href: string; link: string } | null; ratio?: string; note?: ReactNode;
}) {
  const [on, setOn] = useState(false);
  return (
    <figure className="poster-frame" data-k="poster-frame">
      <div className="poster-box" style={{ aspectRatio: ratio }} data-on={on ? "" : undefined}>
        {on ? <iframe src={src} title={title} loading="eager" allow="fullscreen" /> : (
          <div className="poster">
            <span className="poster-tag">{tag}</span>
            <p className="poster-words"><b>{lead}</b><span>{line}</span></p>
            {blocked
              ? <p className="poster-blocked">{blocked.reason} <a href={blocked.href}>{blocked.link}</a></p>
              : <button type="button" className="btn" onClick={() => setOn(true)}><span aria-hidden="true">▶</span> {button}</button>}
          </div>
        )}
      </div>
      <figcaption className="poster-cap"><span>{note}</span>{on ? <button type="button" className="btn quiet" onClick={() => setOn(false)}><span aria-hidden="true">■</span> {off}</button> : null}</figcaption>
    </figure>
  );
}
