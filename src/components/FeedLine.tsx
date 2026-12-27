// The line the kit draws for a feed of a page file (lib/pageapi useFeed): its state in words (connecting, live, the
// line dropped and is being tried again, reading what was missed, offline), how many new items wait while a reader is
// in the list, with a button that shows them, and how many messages were left out because they were not what the page
// reads.
//
// v0.3.286. The list under it does not move: the line and the button each keep the room of the longest thing they may
// say, at any width. The button can be reached (a reader on it holds the list as one in the list does), and pressed by
// the keyboard it leaves the focus on the line. A screen reader is told a change of state, and once how many new items
// wait, never each message: the button and the count of what was left out are outside what it is told.
import { useEffect, useRef, useState } from "react";
import { useCopy } from "../lib/copy";
import { useHold, type Holdable } from "../lib/feedhold";
import { FEED_KEEP_MOST } from "../lib/feedrule";
import type { FeedRead } from "../lib/pageapi";

const STATES = { connecting: "kit.feed.connecting", live: "kit.feed.live", retrying: "kit.feed.retrying", catching: "kit.feedline.catching", partial: "kit.feedline.partial", offline: "kit.feed.offline" } as const;

/** the button that shows what waits: there while something does */
export function Waiting({ read, onShown }: { read: Holdable; onShown: () => void }) {
  const t = useCopy(), on = useHold([read.feed.hold]), n = read.feed.pending;
  return (
    <span {...on}>
      <button type="button" className="btn quiet" data-k="feed-show" onClick={(e) => { const here = document.activeElement === e.currentTarget; read.feed.show(); if (here) onShown(); }}>{t(n === 1 ? "kit.feed.newOne" : "kit.feed.new", { n })}</button>
    </span>
  );
}
/** how many wait, told once: a moment after the first came, so a burst is one count */
export function Told({ n, what }: { n: number; what: string }) {
  const t = useCopy(), latest = useRef(n), [said, setSaid] = useState(0);
  useEffect(() => { latest.current = n; });
  useEffect(() => { const w = setTimeout(() => setSaid(latest.current), 1000); return () => clearTimeout(w); }, []);
  return said ? <>{t("kit.feedline.waits", { n: said, what })}</> : null;
}

export function FeedLine({ read, what }: { read: FeedRead;
  /** what the feed is, in the page's own words ("the ticker"); "the feed" when left out */
  what?: string }) {
  const t = useCopy(), line = useRef<HTMLParagraphElement>(null);
  const w = what || t("kit.feed.what"), f = read.feed, toLine = () => line.current?.focus({ preventScroll: true });
  return (
    <div className="feed-bar">
      <div className="feed-room">
        <p ref={line} tabIndex={-1} className={`note api-line feed-line${f.line === "live" ? "" : " busy-line"}`} role="status" data-feed={f.line}><span>{t(STATES[f.line], { what: w })}</span></p>
        {Object.values(STATES).map((x) => <p key={x} aria-hidden="true" className="note busy-line feed-ghost">{t(x, { what: w })}</p>)}
      </div>
      <div className="feed-room">
        {f.pending > 0 ? <Waiting read={read} onShown={toLine} /> : f.line === "partial" ? <button type="button" className="btn quiet" data-k="feed-again" onClick={() => { toLine(); f.again(); }}>{t("kit.source.again")}</button> : null}
        <span aria-hidden="true" className="btn quiet feed-ghost">{t("kit.feed.new", { n: FEED_KEEP_MOST })}</span>
        <span aria-hidden="true" className="btn quiet feed-ghost">{t("kit.source.again")}</span>
      </div>
      <span className="sr-only" role="status" data-k="feed-told">{f.pending > 0 ? <Told n={f.pending} what={w} /> : null}</span>
      {f.dropped > 0 ? <p className="note" data-k="feed-dropped">{t(f.dropped === 1 ? "kit.feed.droppedOne" : "kit.feed.dropped", { n: f.dropped })}</p> : null}
    </div>
  );
}
