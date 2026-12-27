// The control deck. One framed plate for the foot of a full-screen view: a MacroGroup of `slots` macros (each an icon
// over its label, never cut), the group's Set built into the frame as a tab of its own, and a More handle; a tap on
// More, or a swipe up on it, opens the drawer (the kit's Tray: a sheet from the bottom on a phone, Escape or a drag
// down closes it) with `children`, every option of the view. Setting the slots rings the whole frame in the brand
// colour; pressed (Done) changes the tab's colour only, never its size. On a short or landscape screen the frame
// grows slimmer and its icons sit beside their labels. For tc-look's full screen give it slot="bar".
//
//   <ControlDeck id="spot-ar" set="spot" defaults={["capture", "dome", "depth"]} slot="bar" drawerLabel="Every option">
//     ...the drawer's buttons...
//   </ControlDeck>
//
// The drawer is the deck's own (open, closed), or the page's (`open` and `onOpen`), so a macro can open it too. It is
// drawn in the page's body (a portal), so it shows wherever the deck sits, a custom element's named slot included.
import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useCopy } from "../lib/copy";
import { ICONS } from "../lib/icons";
import type { Slots } from "../lib/macros";
import { MacroGroup } from "./MacroGroup";
import { Tray } from "./Tray";

export interface ControlDeckProps {
  /** the MacroGroup's id: the reader's slots are kept under it */
  id: string;
  /** the macro set the slots draw from (lib/macros defineMacros) */
  set: string;
  slots?: number;
  defaults?: Slots;
  /** the group's name for a screen reader */
  label?: string;
  /** the drawer's name, and its heading if `title` is not given */
  drawerLabel: string;
  /** the drawer's heading; false for none */
  title?: string | false;
  /** The drawer's head in place of the heading, drawn before `children` */
  header?: ReactNode;
  /** The slots written as the reader's own on first mount, so a later change of `defaults` never moves a
   *  reader's buttons (MacroGroup's keepDefaults) */
  keepDefaults?: boolean;
  /** The drawer's close button at its top right (Tray's `close`): on unless false, or its own words */
  close?: boolean | string;
  /** what the drawer holds: every option of the view */
  children: ReactNode;
  /** the drawer held by the page: whether it is open, and what to do when the deck opens or closes it */
  open?: boolean;
  onOpen?: (open: boolean) => void;
  /** tc-look's bar slot, or any slot of a custom element */
  slot?: string;
  /** ids for the More button and the drawer, for the page's own macros and checks */
  moreId?: string;
  drawerId?: string;
  className?: string;
}

export function ControlDeck({ id, set, slots = 3, defaults, keepDefaults, close = true, label, drawerLabel, title, header, children, open, onOpen, slot, className, moreId, drawerId }: ControlDeckProps) {
  const t = useCopy();
  const [own, setOwn] = useState(false);
  const shown = open ?? own;
  const show = (v: boolean) => { if (open === undefined) setOwn(v); onOpen?.(v); };
  const y0 = useRef<number | null>(null);
  return (
    <>
      <div className={`tc-deck plate${className ? ` ${className}` : ""}`} slot={slot} data-k="deck">
        <MacroGroup id={id} set={set} slots={slots} defaults={defaults} keepDefaults={keepDefaults} label={label} />
        <button type="button" id={moreId} className="btn quiet tc-deck-more has-icon" aria-label={t("kit.deck.moreAria")} aria-expanded={shown} onClick={() => show(true)}
          onPointerDown={(e) => { if (e.pointerType !== "mouse") y0.current = e.clientY; }}
          onPointerMove={(e) => { if (y0.current !== null && y0.current - e.clientY > 24) { y0.current = null; show(true); } }}
          onPointerUp={() => { y0.current = null; }} onPointerCancel={() => { y0.current = null; }}>
          <span className="macro-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS.more }} />
          <span className="macro-label">{t("kit.deck.more")}</span>
        </button>
      </div>
      {/* The drawer goes to the page's body. Beside the plate it was a child of whatever holds the deck, and inside tc-look
          (slot="bar") an unslotted <dialog> has no box, open or not */}
      {shown && createPortal(
        <Tray id={drawerId} className="tc-deck-drawer" label={drawerLabel} onClose={() => show(false)} close={close}>
          {header ?? (title === false ? null : <h3>{title ?? drawerLabel}</h3>)}
          {children}
        </Tray>, document.body)}
    </>
  );
}
