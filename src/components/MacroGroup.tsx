// A macro group (lib/macros is the engine): a fixed count of buttons the reader assigns the app's macros to, kept as
// an app pref so they follow the reader. Off, a slot runs its macro; an unset slot is drawn see-through (a quiet
// dashed outline, "unset" to a screen reader) and a tap on it turns setting on. The set toggle (aria-pressed) turns
// every slot into a picker: a tap rolls it to the next macro in the set, a vertical swipe rolls it up or down, the
// label turning like a drum (a plain swap under reduced motion), and the arrow keys roll the focused slot. The same
// macro may sit in several slots. Sizes: each slot at least 48 px, its label 14 px or more; the group is a row that
// fits a phone's width, placed by its owner (absolute inside a full-screen view, never fixed over the page). Markup:
// div.macro-group[data-k=macro-group] > button.macro-slot[data-slot][data-macro] ... +
// button.macro-set[aria-pressed].: `keepDefaults` writes the defaults as the reader's own slots on first mount, so a
// later change of the defaults never moves a reader's buttons. A macro with `pressed` shows lit while on
// (aria-pressed); one with
// `value` says its state after its label ("Dome: small").
import { useEffect, useRef, useState } from "react";
import { usePref } from "../lib/prefs";
import { useCopy } from "../lib/copy";
import { macroById, roll, runMacro, slotsOf, slotsPref, useMacros, useMacroTick, type Slots, iconMarkup } from "../lib/macros";

const SWIPE = 24;   // pixels up or down that roll a slot while setting

export function MacroGroup({ id, set = "main", slots = 3, label, defaults, keepDefaults, className }: {
  id: string; set?: string; slots?: number; label?: string; defaults?: Slots; keepDefaults?: boolean; className?: string;
}) {
  const t = useCopy();
  const macros = useMacros(set);
  useMacroTick();
  const [kept, setKept] = usePref(slotsPref(id));
  // nothing kept yet (a new reader, or the account's prefs said none): the defaults of today become theirs
  const keepNow = !!keepDefaults && !!defaults?.length && kept.length === 0;
  useEffect(() => { if (keepNow && defaults) setKept(defaults.slice(0, slots)); }, [keepNow]);   // eslint-disable-line react-hooks/exhaustive-deps
  const assigned = slotsOf(kept, slots, set, defaults);
  const [setting, setSetting] = useState(false);
  const [rolling, setRolling] = useState<Record<number, 1 | -1>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const reduced = useRef(false);
  useEffect(() => { reduced.current = matchMedia("(prefers-reduced-motion: reduce)").matches; }, []);
  const touch = useRef<{ slot: number; y: number; rolled: boolean } | null>(null);

  const put = (i: number, next: string | null, dir: 1 | -1) => {
    const out = [...assigned]; out[i] = next;
    setKept(out);
    if (!reduced.current) { setRolling((r) => ({ ...r, [i]: dir })); setTimeout(() => setRolling((r) => { const c = { ...r }; delete c[i]; return c; }), 240); }
  };
  const turn = (i: number, dir: 1 | -1) => put(i, roll(set, assigned[i], dir), dir);

  async function press(i: number) {
    if (setting) { turn(i, 1); return; }
    const m = macroById(set, assigned[i]);
    if (!m) { setSetting(true); return; }
    setBusy(i);
    await runMacro(m);
    setBusy(null);
  }
  function keys(e: React.KeyboardEvent, i: number) {
    if (!setting) return;
    if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); turn(i, e.key === "ArrowDown" ? 1 : -1); }
  }
  // a vertical swipe on a slot while setting rolls it (the pointer is captured, so a swipe that leaves the button counts)
  function down(e: React.PointerEvent<HTMLButtonElement>, i: number) {
    if (!setting || e.pointerType === "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    touch.current = { slot: i, y: e.clientY, rolled: false };
  }
  function move(e: React.PointerEvent<HTMLButtonElement>) {
    const t = touch.current; if (!t || t.rolled) return;
    const dy = e.clientY - t.y;
    if (Math.abs(dy) < SWIPE) return;
    t.rolled = true;
    turn(t.slot, dy < 0 ? 1 : -1);   // a swipe up rolls on to the next, down back to the one before
  }
  function up(e: React.PointerEvent<HTMLButtonElement>) {
    const t = touch.current; touch.current = null;
    if (t?.rolled) e.preventDefault();
  }

  return (
    <div className={`macro-group${setting ? " setting" : ""}${className ? ` ${className}` : ""}`} role="group" aria-label={label ?? t("kit.macros.label")} data-k="macro-group" data-group={id} data-setting={setting ? "yes" : "no"}>
      {assigned.map((mid, i) => {
        const m = macroById(set, mid);
        const on = !setting && m?.pressed ? m.pressed() : undefined;
        const word = m?.value ? m.value() : "";
        const text = m ? (word ? `${m.label}: ${word}` : m.label) : setting ? t("kit.macros.unset") : "";
        const icon = iconMarkup(m?.icon);   // The macro's own icon, before its label
        return (
          <button key={i} type="button" className={`btn macro-slot${m ? "" : " unset"}${on ? " on" : ""}${icon ? " has-icon" : ""}${rolling[i] ? ` roll roll-${rolling[i] > 0 ? "up" : "down"}` : ""}`} data-slot={i} data-macro={m?.id ?? ""}
            aria-label={setting ? t("kit.macros.slotSetting", { n: i + 1, what: m ? m.label : t("kit.macros.unsetLower") }) : m ? (word ? `${m.hint ?? m.label}: ${word}` : m.hint ?? m.label) : t("kit.macros.slotUnset", { n: i + 1 })}
            aria-pressed={on}
            aria-busy={busy === i || undefined} disabled={busy === i} title={m?.hint}
            onClick={(e) => { if (touch.current?.rolled) { e.preventDefault(); return; } void press(i); }} onKeyDown={(e) => keys(e, i)}
            onPointerDown={(e) => down(e, i)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            {icon && <span className="macro-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: icon }} />}
            <span className="macro-label">{text}</span>
          </button>
        );
      })}
      <button type="button" className="btn quiet macro-set" aria-pressed={setting} aria-label={setting ? t("kit.macros.doneLabel") : t("kit.macros.setLabel")} data-k="macro-set"
        disabled={!macros.length} onClick={() => setSetting(!setting)}>{setting ? t("kit.macros.done") : t("kit.macros.set")}</button>
    </div>
  );
}
