// A picture, readable at any height (lib/picture): a Blob fitted to the column's width, never shrunk to fit a box, in a
// scroll region of its own at most 80 % of the screen tall, so a full-page capture 1920 by 26,000 is as wide as the
// column and is read by scrolling it. "Actual size" shows one picture pixel to one CSS pixel; then the region scrolls
// sideways, and the page never does. A line says where the reader is in a tall picture ("About a third of the way
// down"), said politely once the scrolling stops, never on every frame. Nothing moves on its own, so there is nothing
// for reduced motion to stop; a switch of size keeps the reader's place at once. No zoom of its own beyond the
// browser's, and no lightbox: the picture is read where it is. When the browser cannot decode it at all (damaged, or
// cut short before its first pixels, its header whole), the box goes and a line says so. One cut inside its pixels
// Chrome shows as far as it goes and calls loaded, so that is shown as it is.
//
// For a screen reader: the picture's alt text and the region's name come from the caller (what the picture is, in
// words, never a file name alone when there is better); the region takes the keyboard's focus when there is
// something to scroll, so arrows and Page Down move it.
//
//   <PictureView picture={blob} alt="example.com/news, the whole page at 390 pixels wide" caption="Taken 3 minutes ago." />
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { pictureSize, useObjectUrl, whereIn, type PictureSize } from "../lib/picture";

export type PictureFit = "width" | "actual";

export function PictureView({ picture, alt, label, caption, fit: fitFirst = "width", className }: {
  picture: Blob;
  /** what the picture is, in words: the img's alt text */
  alt: string;
  /** the scroll region's name for a screen reader; defaults to the alt text */
  label?: string;
  /** a line under it, for every reader: where and when it is from */
  caption?: React.ReactNode;
  /** "width" (the default) fits the column's width, never wider than the picture; "actual" is one picture pixel to one CSS pixel */
  fit?: PictureFit;
  className?: string;
}) {
  const url = useObjectUrl(picture);
  const [size, setSize] = useState<PictureSize | null>(null);
  const [fit, setFit] = useState<PictureFit>(fitFirst);
  const [room, setRoom] = useState({ w: 0, down: false, across: false });
  const [where, setWhere] = useState("");
  const [broken, setBroken] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const keep = useRef<number | null>(null);

  // the size from the first bytes, before the picture is decoded, so its place is kept and no row jumps
  useEffect(() => {
    let dead = false;
    setSize(null);
    setBroken(false);
    pictureSize(picture).then((s) => { if (!dead && s) setSize(s); }, () => { /* the img's own size follows */ });
    return () => { dead = true; };
  }, [picture]);

  const measure = useCallback(() => {
    const el = box.current;
    if (!el) return;
    const down = el.scrollHeight > el.clientHeight + 1, across = el.scrollWidth > el.clientWidth + 1;
    setRoom((r) => (r.w === el.clientWidth && r.down === down && r.across === across ? r : { w: el.clientWidth, down, across }));
    const most = el.scrollHeight - el.clientHeight;
    const words = down ? whereIn(most > 0 ? el.scrollTop / most : 0) : "";
    setWhere((w) => (w === words ? w : words));
  }, []);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    const img = el.querySelector("img");
    if (img) ro.observe(img);
    return () => ro.disconnect();
  }, [measure, url]);
  // the where-line follows the scrolling, but is written once it has stopped for a moment: a polite line that changed
  // on every frame would be read over and over
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const on = () => { clearTimeout(t); t = setTimeout(measure, 400); };
    el.addEventListener("scroll", on, { passive: true });
    return () => { el.removeEventListener("scroll", on); clearTimeout(t); };
  }, [measure]);
  // a switch of size keeps how far down the reader was, at once (no smooth scroll, so reduced motion has nothing to stop)
  useLayoutEffect(() => {
    const el = box.current, f = keep.current;
    if (!el || f == null) return;
    keep.current = null;
    el.scrollTop = f * Math.max(0, el.scrollHeight - el.clientHeight);
    el.scrollLeft = 0;
    measure();
  }, [fit, measure]);
  const choose = (f: PictureFit) => {
    const el = box.current;
    if (f === fit) return;
    if (el) { const most = el.scrollHeight - el.clientHeight; keep.current = most > 0 ? el.scrollTop / most : 0; }
    setFit(f);
  };

  // decoded, the browser's own size wins (the header's is a first guess, for the place kept before it)
  const loaded = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth: nw, naturalHeight: nh } = e.currentTarget;
    if (nw && nh && (nw !== size?.width || nh !== size?.height)) setSize({ width: nw, height: nh });
    measure();
  };
  // the bytes did not decode (cut short or damaged, though the header read): no box of the header's size, no where-line
  // and no tab stop, but a line that says so, for every reader
  const failed = () => { setBroken(true); setWhere(""); setRoom({ w: 0, down: false, across: false }); };
  const w = broken ? undefined : size?.width, h = broken ? undefined : size?.height;
  // the switch is offered when it would change something: the picture is wider than the column
  const wider = !broken && (fit === "actual" || (!!w && room.w > 0 && w > room.w + 1));
  const style: React.CSSProperties = w ? (fit === "actual" ? { width: `${w}px`, maxWidth: "none" } : { maxWidth: `${w}px` }) : {};
  const cls = className ? `kpicture ${className}` : "kpicture";
  return (
    <figure className={cls} data-fit={fit}>
      {!broken && (wider || where) && (
        <div className="kpicture-bar">
          {wider && (
            <div className="seg" role="group" aria-label="How big to show the picture">
              <button type="button" aria-pressed={fit === "width"} onClick={() => choose("width")}>Fit the width</button>
              <button type="button" aria-pressed={fit === "actual"} onClick={() => choose("actual")}>Actual size</button>
            </div>
          )}
          <p className="kpicture-where" aria-live="polite">{where}</p>
        </div>
      )}
      {!broken && (
        <div className="kpicture-scroll" ref={box} role="region" aria-label={label ?? alt} tabIndex={room.down || room.across ? 0 : undefined}>
          {url && <img src={url} alt={alt} width={w} height={h} decoding="async" style={style} onLoad={loaded} onError={failed} />}
        </div>
      )}
      <p className="kpicture-said" role="status">{broken ? "Could not show this picture: its bytes are cut short or damaged." : ""}</p>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}
