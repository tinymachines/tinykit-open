// A box for a drawing: the page's ground with a line round it, a canvas or an SVG filling it, a line in the middle
// until the drawing is ready (`fallback`: "Drawing the cube."; or why it cannot be), a hint in its corner ("drag to
// turn it"), and a caption under it. Its shape is a ratio ("2 / 1", "1") or a height ("24rem"). `ready` marks it
// data-ready for a check. From an app's .hb-well, an app's figures and an app's dome.
import type { ReactNode } from "react";

export function Well({ children, ratio, height, fallback, hint, caption, ready = false, label }: {
  children: ReactNode; ratio?: string; height?: string; fallback?: ReactNode; hint?: string; caption?: ReactNode; ready?: boolean; label?: string;
}) {
  const box = (
    <div className="tc-well" data-ready={ready ? "" : undefined} style={{ aspectRatio: ratio, height }} role={label ? "group" : undefined} aria-label={label}>
      {children}
      {!ready && fallback ? <div className="tc-well-fallback" role="status">{fallback}</div> : null}
      {hint ? <span className="tc-well-hint">{hint}</span> : null}
    </div>
  );
  return caption ? <figure className="tc-well-fig">{box}<figcaption>{caption}</figcaption></figure> : box;
}
