// A list of rows a reader taps into (the app language's tap-to-open batch). `Items` is the list; each `Item` a row:
// its title, a line under it, a value or a word at its end (`meta`), a tag, and the way in. With `href` the whole row
// is one link; with `onPress` the whole row is one button that gives the row's `id` (a page file opens a Tray on it);
// with neither it is a row to read. A row that opens something ends with an arrow a screen reader is not given. Every
// row that opens is at least 44 px tall, its words wrap, and nothing in it is wider than a phone.
//
//   <Items label="Rooms">
//     <Item id="kitchen" title="The kitchen" line="Two sensors, read hourly" meta="21 C" onPress={setOpen} />
//   </Items>
import type { ReactNode } from "react";
import { onLink } from "../lib/router";
import { Tag, type Tone } from "./Tag";

export function Items({ label, children }: { label?: string; children: ReactNode }) {
  return <ul className="items" aria-label={label} data-k="items">{children}</ul>;
}

export function Item({ id, title, line, meta, tag, tone = "grey", href, onPress, current = false }: {
  /** what the row gives when pressed */
  id?: string;
  title: string;
  line?: ReactNode;
  /** a value or a word at the row's end: "21 C", "3 new" */
  meta?: string;
  /** a word in a small box under the title */
  tag?: string;
  tone?: Tone;
  href?: string;
  onPress?: (id: string) => void;
  /** the row that is open now (aria-current) */
  current?: boolean;
}) {
  const opens = !!href || !!onPress;
  const body = (
    <>
      <span className="item-words">
        <b className="item-title">{title}</b>
        {line ? <span className="item-line">{line}</span> : null}
        {tag ? <span className="item-tag"><Tag tone={tone} small>{tag}</Tag></span> : null}
      </span>
      {meta ? <span className="item-meta">{meta}</span> : null}
      {opens ? <span className="item-go" aria-hidden="true">›</span> : null}
    </>
  );
  const mark = current ? { "aria-current": true as const } : {};
  return (
    <li className={"item" + (opens ? " opens" : "")} data-id={id}>
      {href ? <a className="item-row" href={href} onClick={href.startsWith("/") ? onLink : undefined} {...mark}>{body}</a>
        : onPress ? <button type="button" className="item-row" onClick={() => onPress(id ?? "")} {...mark}>{body}</button>
        : <div className="item-row">{body}</div>}
    </li>
  );
}
