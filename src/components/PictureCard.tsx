// A card led by a picture: a cover at a fixed shape (a workspace's first figure, a person's photo), cropped to fill
// it, then the title and a line under it, as a tile in a grid (ul.grid3). With no picture, or one that fails to load,
// a plain block of the same shape holds the place and says so in words, so the grid keeps its rows. The whole card is
// one link when it has an address.
//
//   <ul className="grid3">
//     <li><PictureCard href="/lab/qed-qcd" picture="/lab/qed-qcd/fig1.png" alt="The running coupling" title="QED and QCD" line="Two couplings, one plot" /></li>
//   </ul>
//
// `shape` is the cover's width to height ("16/9", the default; "4/3", "3/2", "1/1" for a face); `fit="contain"`
// shows a figure whole on the panels' colour instead of cropping it. The picture loads lazily, below the fold.
//
// The cover is held to its shape whatever the picture's own (a tall figure, 480 by 1040, drew whole and made its card
// 744px tall beside rows of 192: the picture now fills the shape's box and is cropped to it, base.css .pic-card
// .pic). And the plain block says words, not the title's first letter: the kit's "No picture yet" in the reader's
// language, or the page's own (`none="No visualization yet"`).
import { useState, type ReactNode } from "react";
import { useCopy } from "../lib/copy";
import { onLink } from "../lib/router";

export type Shape = "16/9" | "4/3" | "3/2" | "1/1";

export function PictureCard({ href, picture, alt = "", title, line, shape = "16/9", fit = "cover", none, children }: {
  href?: string;
  /** the cover's address; left out, the plain block */
  picture?: string;
  /** what the picture shows, for a reader who cannot see it ("" when the title says it all) */
  alt?: string;
  title: string;
  line?: ReactNode;
  shape?: Shape;
  fit?: "cover" | "contain";
  /** the plain block's words, where there is no picture or it failed to load; the kit's "No picture yet" when left out */
  none?: string;
  /** more under the line: a tag, a date */
  children?: ReactNode;
}) {
  const t = useCopy();
  const [broken, setBroken] = useState(false);
  const cover = picture && !broken
    ? <img src={picture} alt={alt} loading="lazy" decoding="async" onError={() => setBroken(true)} style={{ objectFit: fit }} />
    : <span className="pic-none">{none ?? t("kit.pic.none")}</span>;
  const body = (
    <>
      <span className="pic" style={{ aspectRatio: shape }}>{cover}</span>
      <b className="pic-title">{title}</b>
      {line ? <span className="pic-line">{line}</span> : null}
      {children}
    </>
  );
  return href
    ? <a className="card pic-card" href={href} onClick={href.startsWith("/") ? onLink : undefined}>{body}</a>
    : <div className="card pic-card">{body}</div>;
}
