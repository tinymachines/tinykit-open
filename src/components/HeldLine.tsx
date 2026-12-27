// The line over a list that is held still under a reader (lib/heldrows): how many new rows wait, as the button that
// shows them. It keeps the button's room whether or not one waits, so the list under it does not move, and a screen
// reader is told how many wait once, not each time the list is read.
import { useRef } from "react";
import { useCopy } from "../lib/copy";
import type { Holdable } from "../lib/feedhold";
import { Told, Waiting } from "./FeedLine";

export function HeldLine({ read, what }: { read: Holdable;
  /** what the list is, in the page's own words ("the activity") */
  what?: string }) {
  const t = useCopy(), line = useRef<HTMLDivElement>(null), n = read.feed.pending;
  return (
    <div ref={line} tabIndex={-1} className="feed-bar" data-k="held-line" data-waiting={n}>
      <div className="feed-room">
        {n > 0 ? <Waiting read={read} onShown={() => line.current?.focus({ preventScroll: true })} /> : null}
        <span aria-hidden="true" className="btn quiet feed-ghost">{t("kit.feed.new", { n: 500 })}</span>
      </div>
      <span className="sr-only" role="status" data-k="feed-told">{n > 0 ? <Told n={n} what={what || t("kit.feed.what")} /> : null}</span>
    </div>
  );
}
