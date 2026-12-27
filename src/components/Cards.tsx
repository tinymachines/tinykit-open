// A grid of cards: PictureCards three across at a desk's width and one under another on a phone, in the kit's .grid3.
// A page file gives it PictureCards as children, one each, or an
// `each` over a list.
//
//   <Cards label="The workspaces"><PictureCard title="QED and QCD" picture="/lab/qed/fig1.png" href="/lab/qed" /></Cards>
import type { ReactNode } from "react";

export function Cards({ label, children }: { label?: string; children: ReactNode }) {
  return <div className="grid3 cards" role="group" aria-label={label} data-k="cards">{children}</div>;
}
