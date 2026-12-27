// An action group: related buttons, aligned and the same size at every width.
//
// One group is the presses that answer one thing. It owns three things the buttons used to own one by one:
// - Size: every button in a group is the same width and the same height, in a grid. How many across is decided from
//   the labels (short ones three across, longer two, a sentence one), so a label wraps inside its button and never
//   pushes its neighbour to another size; a last odd one takes the whole row. `row` is the form beside a list row:
//   as wide as the widest label, side by side, and the whole width under the row on a phone.
// - State: while one press is out, that button says what it is doing (aria-busy) and the rest hold; the group says so
//   too (data-busy). A press that fails is said once, under the group, as an alert. A press that asks first shows
//   Confirm in the group's place.
// - Order: the ink press first (main), then solid and quiet ones, the press that loses something last; `link` presses
//   (Edit, Cancel, Later) sit on one foot line under the grid, the first at the left and the last at the right.
// WorkButton is one press with its own line; this is several that answer one thing, sized and held together.
import { useState, type ReactNode } from "react";
import { Confirm } from "./Confirm";

export interface Act {
  id: string;
  /** the button's words at rest */
  label: string;
  /** its words while the press is out, bare: "Sending" */
  working?: string;
  /** main: the one that matters (the ink fill); solid: an everyday one (the tinted fill); quiet: the rest (the
   *  outline, and what a press with no kind is); danger: it loses something; link: a foot-line press */
  kind?: "main" | "solid" | "quiet" | "danger" | "link";
  /** the press. A promise holds the group until it settles; a rejection is said under the group. */
  run: () => Promise<unknown> | void;
  /** asked before the press runs */
  confirm?: { title: string; text: string; yes: string };
  disabled?: boolean;
  /** a mark before the label */
  icon?: ReactNode;
  /** a toggle that opens something under the row: said as aria-expanded */
  expanded?: boolean;
  /** a link press that sits at the foot line's far end (Later) */
  end?: boolean;
  /** when the label alone does not say what it acts on (a row of many) */
  ariaLabel?: string;
}

const across = (labels: string[]) => {
  const longest = Math.max(0, ...labels.map((l) => l.length));
  return Math.min(labels.length, longest > 30 ? 1 : longest > 13 ? 2 : 3);
};

export function ActionGroup({ acts, label, row = false, held = false, onBusy, say, children }: {
  acts: Act[];
  /** the group's name for a screen reader: what these presses answer */
  label: string;
  /** beside a list row, not under a card */
  row?: boolean;
  /** another group on the same thing is busy: every button here holds */
  held?: boolean;
  /** told the id of the press that is out, and null when it ends: for a card with several groups */
  onBusy?: (id: string | null) => void;
  /** a failure in words; default the error's own message */
  say?: (e: unknown) => string;
  /** more for the foot line (a note, a link) */
  children?: ReactNode;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [fail, setFail] = useState<string | null>(null);
  const [asking, setAsking] = useState<Act | null>(null);
  const press = async (a: Act, confirmed = false) => {
    if (a.confirm && !confirmed) { setAsking(a); return; }
    setAsking(null); setFail(null);
    let out: Promise<unknown> | void;
    try { out = a.run(); } catch (e) { setFail(say ? say(e) : e instanceof Error ? e.message : String(e)); return; }
    if (!out) return;
    setBusy(a.id); onBusy?.(a.id);
    try { await out; }
    catch (e) { setFail(say ? say(e) : e instanceof Error ? e.message : String(e)); }
    finally { setBusy(null); onBusy?.(null); }
  };
  const main = acts.filter((a) => a.kind !== "link");
  const links = acts.filter((a) => a.kind === "link");
  const cols = across(main.map((a) => a.label));
  const off = (a: Act) => a.disabled || held || (busy !== null && busy !== a.id);
  return (
    <div className={"acts-group" + (row ? " row" : "")} role="group" aria-label={label} data-k="action-group" data-busy={busy ? "yes" : "no"}>
      {asking?.confirm
        ? <Confirm title={asking.confirm.title} text={asking.confirm.text} yes={asking.confirm.yes} onYes={() => void press(asking, true)} onNo={() => setAsking(null)} />
        : <>
          {main.length > 0 && (
            <div className="acts" style={{ "--acts-cols": cols } as React.CSSProperties} data-cols={cols}>
              {main.map((a) => (
                <button key={a.id} type="button" data-act={a.id} aria-label={a.ariaLabel}
                  className={"btn" + (a.kind === "main" ? "" : a.kind === "solid" ? " solid" : " quiet") + (a.kind === "danger" ? " danger" : "")}
                  aria-expanded={a.expanded} disabled={off(a) || busy === a.id} aria-busy={busy === a.id || undefined} onClick={() => void press(a)}>
                  {busy === a.id && a.working ? <span className="acts-doing">{a.working}</span> : <>{a.icon}{a.label}</>}
                </button>
              ))}
            </div>
          )}
          {(links.length > 0 || children) && (
            <div className="acts-foot">
              {links.map((a) => (
                <button key={a.id} type="button" data-act={a.id} className={"linkish" + (a.end ? " end" : "")} aria-label={a.ariaLabel} aria-expanded={a.expanded} disabled={off(a) || busy === a.id} aria-busy={busy === a.id || undefined} onClick={() => void press(a)}>
                  {busy === a.id && a.working ? <span className="acts-doing">{a.working}</span> : a.label}
                </button>
              ))}
              {children}
            </div>
          )}
        </>}
      {fail && <p className="offline acts-fail" role="alert">{fail}</p>}
    </div>
  );
}
