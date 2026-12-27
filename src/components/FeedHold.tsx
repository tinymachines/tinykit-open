// What holds a feed's list still under a reader: while a pointer is over the list, or the focus is in it, the feed
// keeps its new items back (lib/pageapi useFeed `hold`), and the kit's line says how many wait. When the reader
// leaves, they are shown. So a row never moves from under a finger, a mouse or a screen reader's place. A block that
// draws several feeds holds every one of them (it held the first).
import { useRef, type ReactNode } from "react";
import { useHold, type Holdable } from "../lib/feedhold";

export function FeedHold({ read, children }: { read: Holdable | readonly Holdable[]; children: ReactNode }) {
  const top = useRef<HTMLSpanElement>(null), on = useHold((Array.isArray(read) ? read as readonly Holdable[] : [read as Holdable]).map((r) => r.feed.hold), top);
  return <div className="feed-hold" data-k="feed-hold" {...on}><span ref={top} className="feed-top" aria-hidden="true" />{children}</div>;
}
