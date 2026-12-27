// An empty state: what a part of a page says when it has nothing to show, as a block that holds the part's place: a
// title ("No outages this week"), a line under it (why, or what will fill it), and a way on where there is one, a
// quiet press 44 px tall (`href` and `link`, its words). It says what is so, not that something broke: a failure is
// Waiting's, a list narrowed to nothing by a filter is an each's `empty`.
//
//   <Empty title="No outages this week" line="The last one was on 2 December." href="/outages" link="Every outage" />
import type { ReactNode } from "react";
import { onLink } from "../lib/router";

export function Empty({ title, line, href, link }: {
  title: string;
  line?: ReactNode;
  /** where the way on goes */
  href?: string;
  /** the way on's words: "Every outage"; with href and no words, no way on */
  link?: string;
}) {
  return (
    <div className="empty-state" data-k="empty">
      <p className="empty-title">{title}</p>
      {line ? <p className="empty-line">{line}</p> : null}
      {href && link ? <a className="btn quiet" href={href} onClick={href.startsWith("/") ? onLink : undefined}>{link}</a> : null}
    </div>
  );
}
