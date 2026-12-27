// Hand a thing to one of a roster (an agent, a person, a queue): pick who from the list, pick which item when there
// are several, say what to do in your own words, and send; then it says where it went. The words go as typed. The
// roster and the sending are the app's (`targets`, `onSend`); `reread` asks for the roster again. From an app's
// ToAgent (a mail piped to an agent's project); an app's Ask and tinykit want the same.
import { useState, type ReactNode } from "react";
import { WorkButton } from "./WorkButton";

export interface HandTarget { id: string; name: string; note?: string }

export function HandTo({ targets, items = [], what = "What should it do with this?", placeholder, onSend, onClose, reread, foot, title = "Hand it on" }: {
  targets: HandTarget[] | null;
  items?: { id: string; label: string }[];
  what?: string; placeholder?: string;
  /** sends it; resolves to the words that say where it went */
  onSend: (target: HandTarget, item: string | null, note: string) => Promise<string>;
  onClose?: () => void;
  reread?: () => void;
  foot?: ReactNode;
  title?: string;
}) {
  const [who, setWho] = useState(""), [item, setItem] = useState(items[items.length - 1]?.id ?? ""), [note, setNote] = useState(""), [sent, setSent] = useState("");
  const t = targets?.find((x) => x.id === (who || targets[0]?.id));
  return (
    <section className="sheet hand-to" data-k="hand-to">
      <p className="kicker"><b>{title}</b></p>
      {targets === null ? <p className="note">Reading who is there.</p> : targets.length === 0 ? <p className="note">Nobody is on the list just now.</p> : (
        <>
          <p className="field"><label>Who <select value={t?.id ?? ""} onChange={(e) => setWho(e.target.value)}>{targets.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label></p>
          {t?.note ? <p className="note">{t.note}{reread ? <> <button type="button" className="linkish" onClick={reread}>Read the list again</button></> : null}</p> : null}
          {items.length > 1 ? <p className="field"><label>Which <select value={item} onChange={(e) => setItem(e.target.value)}>{[...items].reverse().map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label></p> : null}
          <p className="field"><label>{what}<textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder={placeholder} /></label></p>
          {sent ? <p className="note" role="status" data-k="hand-said">{sent}</p> : null}
          <p className="controls">
            <WorkButton label={`Send to ${t?.name ?? "them"}`} working="Sending" onPress={async () => { if (!t || !note.trim()) throw new Error("Say what to do first"); const s = await onSend(t, item || null, note); setSent(s); setNote(""); }} />
            {onClose ? <button type="button" className="btn quiet" onClick={onClose}>Close</button> : null}
          </p>
          <p className="note">Your words go exactly as typed.</p>
          {foot}
        </>
      )}
    </section>
  );
}
