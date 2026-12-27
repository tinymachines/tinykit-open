// The read panel: a view's words on a plate, small and mono, in three levels: the head sentence in bold, a small key
// ("In view"), then a row each (a name, and the rest lined up on the right), `max` rows at most and "+N more" for the
// rest, so it never scrolls. Taps go through it to the view under it. Words that change every second (a phone turning
// in the hand) are spoken only when they have held for `hold` ms and differ from the last spoken, in a polite live
// line of their own, so a screen reader is not talked over. With `heightVar` the panel puts its height (and an 8 px
// gap; 0 when it goes) in that CSS variable on the page's root, for what stands under it. The page places it
// (position: fixed, its corner); lib/lookRead turns tc-look's words into the parts.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useCopy } from "../lib/copy";
import type { ReadParts } from "../lib/lookRead";

export interface ReadPanelProps {
  parts: ReadParts;
  /** the group's name for a screen reader: "Info" */
  label: string;
  max?: number;
  /** what is spoken once it holds still (the words as one string); omitted, nothing is spoken */
  spoken?: string;
  hold?: number;
  heightVar?: string;
  className?: string;
  id?: string;
}

export function ReadPanel({ parts, label, max = 4, spoken, hold = 2500, heightVar, className, id }: ReadPanelProps) {
  const t = useCopy();
  const box = useRef<HTMLDivElement>(null);
  const [said, setSaid] = useState("");
  useEffect(() => {
    if (spoken === undefined) return;
    const h = setTimeout(() => setSaid((was) => (was === spoken ? was : spoken)), hold);
    return () => clearTimeout(h);
  }, [spoken, hold]);
  useLayoutEffect(() => {
    const el = box.current; if (!heightVar || !el) return;
    const root = document.documentElement.style;
    const put = () => root.setProperty(heightVar, el.offsetHeight > 0 ? `${Math.ceil(el.offsetHeight) + 8}px` : "0px");
    const ro = new ResizeObserver(put); ro.observe(el); put();
    return () => { ro.disconnect(); root.removeProperty(heightVar); };
  }, [heightVar]);
  const over = parts.rows.length - max;
  const rows = parts.rows.slice(0, over > 0 ? max - 1 : max);
  return (
    <>
      <div ref={box} id={id} className={`tc-read plate${className ? ` ${className}` : ""}`} role="group" aria-label={label} data-k="read-panel">
        <b className="tc-read-head">{parts.head}</b>
        {parts.key && <span className="tc-read-k">{parts.key}</span>}
        {parts.raw && <span className="tc-read-raw">{parts.raw}</span>}
        {rows.length > 0 && (
          <span className="tc-read-list">
            {rows.map(([name, rest], i) => <span className="tc-read-row" key={i}><b>{name}</b><span>{rest}</span></span>)}
            {over > 0 && <span className="tc-read-more">{t("kit.deck.readMore", { n: over + 1 })}</span>}
          </span>
        )}
      </div>
      {spoken !== undefined && <p className="sr-only" aria-live="polite">{said}</p>}
    </>
  );
}
