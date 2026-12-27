// A gallery: pictures as a grid of small squares (or `shape`), each a press at least 44 px across that opens the
// picture whole in a Tray, a drawer on a phone, with its caption, which of how many it is, and Previous and Next. The
// Tray closes by its button, Escape or the dim, and the focus goes back to the square that opened it. Which picture
// is open is the gallery's own, like a fold's open: not page state, not in the address. A picture with no address is
// left out. For pictures that each lead somewhere, Cards of PictureCards.
//
//   <Gallery label="The workshop" pictures={[{ src: "/w/1.jpg", alt: "The bench", caption: "The bench, from the door" }]} />
import { useState } from "react";
import { useCopy } from "../lib/copy";
import { Tray } from "./Tray";

export function Gallery({ pictures, label, shape = "1/1" }: {
  pictures: { src: string; alt: string; caption?: string }[];
  /** what the pictures are of: the gallery's name for a screen reader */
  label?: string;
  /** the squares' shape, width to height */
  shape?: "1/1" | "4/3" | "16/9";
}) {
  const t = useCopy();
  const shown = pictures.filter((p) => typeof p.src === "string" && p.src.length > 0);
  const [open, setOpen] = useState<number | null>(null);
  const p = open === null ? null : shown[open] ?? null;
  return (
    <>
      <ul className="gallery" aria-label={label} data-k="gallery">
        {shown.map((x, i) => (
          <li key={`${i}-${x.src}`}>
            <button type="button" className="gal-thumb" style={{ aspectRatio: shape }} onClick={() => setOpen(i)} aria-label={t("kit.gallery.open", { what: x.caption || x.alt })}>
              <img src={x.src} alt="" loading="lazy" decoding="async" />
            </button>
          </li>
        ))}
      </ul>
      {p && open !== null ? (
        <Tray label={p.caption || p.alt} close onClose={() => setOpen(null)}>
          <figure className="gal-whole">
            <img src={p.src} alt={p.alt} />
            {p.caption ? <figcaption>{p.caption}</figcaption> : null}
          </figure>
          {shown.length > 1 ? (
            <div className="gal-step">
              <button type="button" className="btn quiet" data-k="gal-prev" disabled={open === 0} onClick={() => setOpen(open - 1)}>{t("kit.gallery.prev")}</button>
              <span className="gal-of" aria-live="polite">{t("kit.gallery.of", { n: open + 1, of: shown.length })}</span>
              <button type="button" className="btn quiet" data-k="gal-next" disabled={open === shown.length - 1} onClick={() => setOpen(open + 1)}>{t("kit.gallery.next")}</button>
            </div>
          ) : null}
        </Tray>
      ) : null}
    </>
  );
}
