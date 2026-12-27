// The glossary helper's button: a toggle that turns the explaining of words on and off, a part to put anywhere: a
// page, a menu, a face of a header control. Off until the reader turns it on; the app's own is then remembered for
// that reader in that app (lib/glossarystate).
//
// Beside it, while it is on, is the count of the page's terms. The count is a button too: it opens the list of them,
// each a button that brings the word into view and opens its definition. That is the way in for a keyboard and for a
// screen reader, since a marked word in a page's own text is no element and takes no focus (lib/glossarypage says
// why). The count has its place whether or not it is shown, so turning the helper on moves nothing beside it.
//
// The mark is not settled: "aa" (the letters with a dotted line under them, what a marked word looks like) and "book"
// are here, and any node may be passed in their place.
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useCopy } from "../lib/copy";
import { scopeOf } from "../lib/glossarystate";

const MARKS: Record<string, ReactNode> = {
  aa: <span className="gl-aa">Aa</span>,
  book: <svg viewBox="0 0 20 16" width="20" height="16" aria-hidden="true"><path d="M10 3C8 1.5 5 1 2 1.5V13.5C5 13 8 13.5 10 15C12 13.5 15 13 18 13.5V1.5C15 1 12 1.5 10 3ZM10 3V15" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg>,
};

/** The toggle. scope: whose helper it turns ("app", the app's own, unless said). mark: "aa", "book", or a node of the
 *  app's. label: its words (the kit's "Explain words" unless said). list: the count and the list beside it (on unless
 *  false: a place with no room for it puts <GlossaryList> elsewhere, or leaves it to another toggle). */
export function GlossaryToggle({ scope = "app", mark = "aa", label, list = true, className = "" }: { scope?: string; mark?: "aa" | "book" | ReactNode; label?: string; list?: boolean; className?: string }) {
  const t = useCopy(), s = scopeOf(scope), st = useSyncExternalStore(s.subscribe, s.get, s.get);
  const [open, setOpen] = useState(false);
  const count = useRef<HTMLButtonElement | null>(null);
  const n = st.found.length, shown = st.on && st.ready && n > 0;
  useEffect(() => { if (!shown) setOpen(false); }, [shown]);
  return (
    <span className={`gl${className ? ` ${className}` : ""}`} data-k="glossary-toggle" data-scope={scope} data-on={st.on ? "1" : "0"} data-ready={st.ready ? "1" : "0"} data-found={n}>
      <button type="button" className={`btn${st.on ? "" : " quiet"} gl-btn`} aria-pressed={st.on} onClick={() => s.turn(!st.on)}>
        <span className="gl-mark" aria-hidden="true">{typeof mark === "string" ? MARKS[mark] ?? MARKS.aa : mark}</span>
        <span className="gl-word">{label ?? t("kit.glossary.toggle")}</span>
      </button>
      {list ? <button type="button" ref={count} className="btn quiet gl-n" style={{ visibility: shown ? "visible" : "hidden" }} disabled={!shown} aria-expanded={open} aria-haspopup="dialog"
        aria-label={t("kit.glossary.count", { n })} title={t("kit.glossary.list")} onClick={() => setOpen(!open)}>{n}</button> : null}
      {open && shown ? <GlossaryList scope={scope} anchor={count} onClose={() => setOpen(false)} /> : null}
      <span className="sr-only" role="status">{st.problem || (st.on && st.ready ? (n ? t("kit.glossary.count", { n }) : t("kit.glossary.none")) : "")}</span>
    </span>
  );
}

/** The page's terms, each a button: a press brings the word into view and opens its definition. With an anchor it is
 *  a panel under it, over the page (Escape and a press elsewhere close it); with none it is a list where it is put.
 *  A press puts the keyboard back on the anchor first, so when the definition is closed it returns there. */
export function GlossaryList({ scope = "app", anchor, onClose }: { scope?: string; anchor?: React.RefObject<HTMLElement | null>; onClose?: () => void }) {
  const t = useCopy(), s = scopeOf(scope), st = useSyncExternalStore(s.subscribe, s.get, s.get), id = useId();
  const box = useRef<HTMLDivElement | null>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const floats = !!anchor;
  useLayoutEffect(() => {
    const a = anchor?.current;
    if (!a) return;
    const r = a.getBoundingClientRect(), wide = document.documentElement.clientWidth, w = Math.min(320, wide - 16);
    setAt({ left: Math.max(8, Math.min(r.left, wide - w - 8)) + window.scrollX, top: r.bottom + window.scrollY + 6 });
  }, [anchor]);
  useEffect(() => {
    if (!floats || !at) return;
    const a = anchor?.current ?? null;
    box.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose?.(); a?.focus({ preventScroll: true }); } };
    const away = (e: PointerEvent) => { const to = e.target as Node; if (!box.current?.contains(to) && !a?.contains(to)) onClose?.(); };
    document.addEventListener("keydown", key, true);
    document.addEventListener("pointerdown", away, true);
    return () => { document.removeEventListener("keydown", key, true); document.removeEventListener("pointerdown", away, true); };
  }, [floats, at, anchor, onClose]);
  const list = (
    <div ref={box} className={`gl-list${floats ? " floats" : ""}`} data-k="glossary-list" data-glossary="off" role={floats ? "dialog" : "group"} aria-labelledby={id}
      style={floats ? { left: at?.left ?? 0, top: at?.top ?? 0, visibility: at ? "visible" : "hidden" } : undefined}>
      <p className="gl-list-title" id={id}>{t("kit.glossary.list")}</p>
      {st.found.length ? <ul>{st.found.map((f) => (
        <li key={f.id}><button type="button" data-term={f.id} onClick={() => { anchor?.current?.focus({ preventScroll: true }); onClose?.(); s.show(f.id); }}><span>{f.term}</span>{f.count > 1 ? <span className="n" aria-hidden="true">{f.count}</span> : null}</button></li>
      ))}</ul> : <p className="note">{t("kit.glossary.none")}</p>}
    </div>
  );
  return floats ? createPortal(list, document.body) : list;
}
