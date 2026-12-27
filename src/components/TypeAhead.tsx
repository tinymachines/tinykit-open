// A type-ahead: a text box that offers matches as the reader types, from a list on the page (`items`) or asked of a
// server (`source`). Two kinds, both from myfw's controls (2026-10): free text with suggestions (SuggestInput: what is
// typed is what the form posts) and `pick`, a choice that must be one of the list (ContactPicker: the box shows the
// query while open and the choice while closed, the chosen value in a hidden input under `name`). Matching is
// lib/typeahead's index: case and accents fold away, the best matches first, the matched letters marked.
//
// Accessibility is the point of having one of our own, not an extra:
// - The WAI-ARIA editable combobox with a listbox popup. Focus stays in the box; the highlighted option is named by
//   aria-activedescendant, so a screen reader reads each one as the arrows reach it. It is React in the light DOM
//   on purpose: that reference cannot cross a shadow root, so a web component could not do this properly.
// - A visible label, always (a placeholder is not a label), and the hint read with the box (aria-describedby).
// - What changed is said aloud, politely and once the typing pauses: how many matches, no matches for what was typed,
//   what was chosen. The list appearing is otherwise silent to someone who cannot see it.
// - Keys: Down and Up move (Alt+Down opens without moving), Enter takes the highlighted one, Escape closes the list
//   (and, closed, clears free text), Tab leaves without choosing. In `pick`, Enter never submits the form behind it.
// - The highlight is an outline as well as a fill, the match is bold and underlined rather than coloured, and in
//   forced colours (Windows contrast themes) the highlight uses the system's Highlight colours, so it is never lost.
// - Every option is at least 44 pixels tall, the box's text 18 pixels (a phone does not zoom in on focus).
//
//   <TypeAhead label="Page" items={app().pages} text={(p) => p.title} sub={(p) => p.path} keys={(p) => [p.title, p.path]}
//              pick name="page" value={(p) => p.path} onPick={(p) => navigate(p.path)} />
//   <TypeAhead label="Town" source={(q, signal) => fetch(`/api/v1/towns?q=${encodeURIComponent(q)}`, { signal }).then((r) => r.json())} name="town" />
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { indexOf, type Match } from "../lib/typeahead";

export interface TypeAheadProps<T> {
  /** the box's visible label: required, a combobox needs a name */
  label: string;
  /** a line under the label, read with the box */
  hint?: string;
  /** the list on the page to match against */
  items?: readonly T[];
  /** or: ask for matches (after `min` letters and a `wait` in ms; a slower answer to older typing is dropped) */
  source?: (query: string, signal: AbortSignal) => Promise<readonly T[]>;
  /** an item as shown, and as the box holds it once taken (String) */
  text?: (item: T) => string;
  /** a second line under it */
  sub?: (item: T) => string | undefined;
  /** what an item is found by ([text]) */
  keys?: (item: T) => string[];
  /** a choice that must be one of the list, rather than free text */
  pick?: boolean;
  /** what a pick submits (its text) */
  value?: (item: T) => string;
  /** the form field: free text posts the box itself, a pick its value */
  name?: string;
  /** free text: the box's first text; pick: the value chosen at first */
  defaultValue?: string;
  onPick?: (item: T) => void;
  onText?: (text: string) => void;
  /** at most this many matches shown (8) */
  limit?: number;
  min?: number;
  wait?: number;
  placeholder?: string;
  /** what a match is called, one and many, for what is said aloud: ["match", "matches"] */
  unit?: [string, string];
  className?: string;
}

const marked = (t: string, at: [number, number] | null) =>
  at && at[1] > at[0] ? <>{t.slice(0, at[0])}<mark>{t.slice(at[0], at[1])}</mark>{t.slice(at[1])}</> : t;

export function TypeAhead<T>({
  label, hint, items, source, text = String, sub, keys, pick = false, value, name, defaultValue = "", onPick, onText,
  limit = 8, min = 2, wait = 200, placeholder, unit = ["match", "matches"], className,
}: TypeAheadProps<T>) {
  const id = useId(), listId = `${id}-list`, hintId = `${id}-hint`, optId = (i: number) => `${id}-o${i}`;
  const valueOf = value ?? text;
  const first = pick && items ? items.find((x) => valueOf(x) === defaultValue) ?? null : null;
  const [chosen, setChosen] = useState<T | null>(first);
  const [q, setQ] = useState(pick ? (first ? text(first) : "") : defaultValue);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [got, setGot] = useState<Match<T>[]>([]);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const box = useRef<HTMLInputElement>(null), list = useRef<HTMLUListElement>(null);
  const keysOf = keys ?? ((x: T) => [text(x)]);

  // the list on the page: one index, matched as the reader types
  const index = useMemo(() => (items ? indexOf(items, keysOf) : null), [items]); // eslint-disable-line react-hooks/exhaustive-deps
  // a pick showing its choice offers the whole list again, as a dropdown would, until the reader types
  const query = pick && chosen && q === text(chosen) ? "" : q;
  const local = useMemo(() => (index && open ? index.find(query, limit) : []), [index, open, query, limit]);

  // or a server: after a pause, the older question cancelled, a late answer to it dropped
  const seq = useRef(0);
  useEffect(() => {
    if (!source) return;
    const t = query.trim();
    if (!open || t.length < min) { setGot([]); setBusy(false); return; }
    const mine = ++seq.current, ctl = new AbortController();
    setBusy(true);
    const timer = setTimeout(() => {
      source(t, ctl.signal).then((rows) => {
        if (mine !== seq.current) return;
        const ranked = indexOf(rows, keysOf).find(t, limit);
        const rest = rows.filter((r) => !ranked.some((m) => m.item === r)).map((item): Match<T> => ({ item, rank: 3, field: 0, at: [0, 0] }));
        setGot([...ranked, ...rest].slice(0, limit)); setBusy(false);
      }).catch(() => { if (mine === seq.current) { setGot([]); setBusy(false); } });
    }, wait);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [source, query, open, min, wait, limit]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = source ? got : local;
  const showing = open && shown.length > 0;
  const typed = query.trim();
  const none = open && !busy && !!typed && shown.length === 0 && (!source || typed.length >= min);

  // said aloud once the typing pauses, so a screen reader is not talked over at every letter
  const told = useRef(false);
  useEffect(() => {
    if (!open || busy) return;
    const t = setTimeout(() => {
      if (shown.length) {
        setSaid(`${shown.length} ${shown.length === 1 ? unit[0] : unit[1]}${told.current ? "" : ". Down and up to move, Enter to take one"}.`);
        told.current = true;
      } else if (none) setSaid(`No ${unit[1]} for ${typed}.`);
    }, 450);
    return () => clearTimeout(t);
  }, [open, busy, shown.length, none, typed]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (showing && active >= 0) document.getElementById(optId(active))?.scrollIntoView({ block: "nearest" }); });

  function show() { told.current = false; setOpen(true); }
  function close() { setOpen(false); setActive(-1); if (pick) setQ(chosen ? text(chosen) : ""); }
  function take(m: Match<T>) {
    const t = text(m.item);
    setQ(t); setOpen(false); setActive(-1);
    if (pick) setChosen(m.item);
    setSaid(pick ? `${t}, chosen.` : "");
    onPick?.(m.item); onText?.(t);
    box.current?.focus();
    // a pick's text is selected, so the next letters start a new search rather than add to the choice
    if (pick) requestAnimationFrame(() => box.current?.select());
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    const n = shown.length;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) { show(); if (!e.altKey) setActive(e.key === "ArrowDown" ? 0 : -2); return; }
      if (e.altKey) return;
      setActive((a) => (n ? (e.key === "ArrowDown" ? (a + 1) % n : (a <= 0 ? n - 1 : a - 1)) : -1));
    } else if (e.key === "Enter" && open) {
      const m = active >= 0 ? shown[active] : pick && n === 1 ? shown[0] : null;
      if (m) { e.preventDefault(); take(m); } else if (pick) e.preventDefault();
    } else if (e.key === "Escape") {
      if (open) { e.preventDefault(); e.stopPropagation(); e.nativeEvent.stopImmediatePropagation(); close(); }
      else if (!pick && q) { e.preventDefault(); setQ(""); onText?.(""); }
    } else if (e.key === "Tab" && open) close();
  }
  // Up on a closed box opens at the last match, once the matches are known
  useEffect(() => { if (active === -2 && shown.length) setActive(shown.length - 1); }, [active, shown.length]);

  return (
    <div className={className ? `typeahead ${className}` : "typeahead"}>
      {/* the hint stays outside the label: inside, it would be read twice, as the name and again as the description */}
      <label htmlFor={id}>{label}</label>
      {hint ? <small id={hintId} className="ta-hint">{hint}</small> : null}
      <div className="ta-box">
        <input ref={box} id={id} type="text" role="combobox" aria-autocomplete="list" aria-expanded={showing}
          aria-controls={showing ? listId : undefined} aria-activedescendant={showing && active >= 0 ? optId(active) : undefined}
          aria-describedby={hint ? hintId : undefined} aria-busy={busy || undefined}
          name={pick ? undefined : name} value={q} placeholder={placeholder} autoComplete="off" autoCapitalize="none" spellCheck={false}
          onChange={(e) => { setQ(e.target.value); setActive(-1); if (!open) show(); if (!pick) onText?.(e.target.value); }}
          onFocus={(e) => { if (pick) e.target.select(); if (!open) show(); }}
          onBlur={(e) => { if (!list.current?.contains(e.relatedTarget as Node | null)) close(); }}
          onKeyDown={onKeyDown} />
        {pick && name ? <input type="hidden" name={name} value={chosen ? valueOf(chosen) : ""} /> : null}
        {showing ? (
          <ul ref={list} id={listId} role="listbox" aria-label={label} className="ta-list">
            {shown.map((m, i) => {
              const s = sub?.(m.item);
              return (
                // the keys live on the box, which keeps the focus; an option is reached by aria-activedescendant
                <li key={i} id={optId(i)} role="option" aria-selected={i === active}
                  onPointerDown={(e) => e.preventDefault()} onPointerMove={() => setActive(i)} onClick={() => take(m)}>
                  <span>{marked(text(m.item), m.field === 0 ? m.at : null)}</span>
                  {s ? <small>{m.field > 0 && keysOf(m.item)[m.field] === s ? marked(s, m.at) : s}</small> : null}
                </li>
              );
            })}
          </ul>
        ) : null}
        {none ? <p className="ta-none">No {unit[1]} for “{typed}”.</p> : null}
      </div>
      <p className="sr-only" role="status" aria-live="polite">{said}</p>
    </div>
  );
}
