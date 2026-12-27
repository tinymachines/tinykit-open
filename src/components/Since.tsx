// Since you last looked: the change, not the state. A kicker saying since when, a headline of what moved (the app's
// words: "48 arrived · 3 for you · 45 kept away"), the things newly on the reader in groups, a line of what else
// moved, and Caught up, which moves the mark (the app keeps it, shared across devices) with Undo to put it back.
// Nothing new says so. From an app's SinceYouLooked; an app's inbox and any feed.
import { useState, type ReactNode } from "react";
import { ago } from "../lib/ago";

export function Since({ since, headline, groups = [], moved = [], onSeen, canUndo = false, nothing = "Nothing new since you last looked." }: {
  /** when the reader last looked (ISO), or null for the first look */
  since: string | null;
  headline: ReactNode;
  groups?: { title: string; items: { key: string; name: ReactNode; sub?: ReactNode }[] }[];
  moved?: string[];
  onSeen: (undo: boolean) => Promise<void> | void;
  canUndo?: boolean;
  nothing?: string;
}) {
  const [busy, setBusy] = useState(false), [fail, setFail] = useState("");
  const seen = async (undo: boolean) => { setBusy(true); setFail(""); try { await onSeen(undo); } catch (e) { setFail(`Could not move the mark: ${e instanceof Error ? e.message : String(e)}`); } finally { setBusy(false); } };
  const empty = !groups.some((g) => g.items.length) && !moved.length;
  return (
    <section className="sheet since" aria-label="Since you last looked" data-k="since">
      <div className="since-head">
        <p className="kicker">{since ? <>Since you last looked · <b>{ago(since)}</b></> : <b>The first look</b>}</p>
        <span className="controls">
          {canUndo ? <button type="button" className="linkish" disabled={busy} onClick={() => void seen(true)}>Undo</button> : null}
          <button type="button" className="btn quiet" disabled={busy} onClick={() => void seen(false)}>Caught up</button>
        </span>
      </div>
      {fail ? <p className="note" role="alert">{fail}</p> : null}
      <p className="since-line">{headline}</p>
      {groups.filter((g) => g.items.length).map((g) => (
        <div key={g.title} className="since-group"><p className="kicker">{g.title} · {g.items.length}</p>
          {g.items.map((it) => <p key={it.key} className="since-item"><b>{it.name}</b>{it.sub ? <span> {it.sub}</span> : null}</p>)}
        </div>
      ))}
      {moved.length ? <p className="since-moved">{moved.join(" · ")}</p> : null}
      {empty ? <p className="note">{nothing}</p> : null}
    </section>
  );
}
