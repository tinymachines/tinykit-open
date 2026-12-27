// A transcript with times (lib/transcript): captions read as passages or as lines, a time in focus that the page
// controls, a phrase found across captions, a strip of words (or hits) a minute, a row's actions (open the source at
// that time, quote the passage with where it came from, link to here, follow along), and a clock that keeps pace with
// a recording playing elsewhere. Light DOM throughout, so Read aloud (lib/speech blocksOf), the browser's find and a
// screen reader reach every word; every row is rendered and laid out (no windowing and no content-visibility, which
// hide a row's words from Read aloud). No single-letter keys. TranscriptChapters is the chapters as a list, with "Go
// to a time". First for a recording's captions.
//   <Transcript segs={segs} marks={marks} label="Captions, with times" t={t} onTime={(t) => setT(t)} q={q} onFind={setQ}
//     length={382} sourceAt={(t) => `https://example.org/v?t=${t}`} sourceLabel="Open the recording" cite={{ title, by, source }} />
import "../widgets/jsx";
import "../widgets/tc-scrub.js";
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { clock, isoDuration, parseClock } from "../lib/clock";
import { findIn, markSeg, partsAt, passageAt, passages, perBucket, quote, rowAt, textOf, type Hit, type Mark, type Passage, type Seg } from "../lib/transcript";

export type TranscriptWhy = "press" | "scrub" | "find" | "follow" | "go";
type View = "passages" | "lines";
type Cite = { title: string; by?: string; source: string; got?: string; ref?: string };

const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const SPEEDS = [1, 1.25, 1.5, 2];
/** the hits in one caption: their numbers and where they lie in its text */
type SegHits = { n: number; at: [number, number] }[];

/** one caption's text with its sound tags, changes of speaker and hits marked */
function Caption({ g, hits, now, lead }: { g: Seg; hits?: SegHits; now: number; lead: boolean }) {
  const out: React.ReactNode[] = [];
  partsAt(g.text).forEach((p, k) => {
    if (p.k === "turn") {
      out.push(<span key={k} className="tr-turn">{lead && k === 0 ? null : <br />}<span aria-hidden="true">» </span><span className="sr-only">Another speaker. </span></span>);
      return;
    }
    if (out.length) out.push(" ");
    if (p.k === "snd") { out.push(<span key={k} className="tr-snd">{p.s}</span>); return; }
    let at = p.at;
    for (const h of hits ?? []) {
      const a = Math.max(h.at[0], p.at), b = Math.min(h.at[1], p.to);
      if (a >= b) continue;
      if (a > at) out.push(g.text.slice(at, a));
      out.push(<mark key={`${k}-${h.n}`} className={h.n === now ? "tr-hit now" : "tr-hit"} data-n={h.n}>{g.text.slice(a, b)}</mark>);
      at = b;
    }
    if (at < p.to) out.push(g.text.slice(at, p.to));
  });
  return <span data-s={g.t}>{out}</span>;
}

interface RowProps {
  uid: string; row: Passage; segs: Seg[]; marks: Mark[]; markIds: number[];
  here: boolean; open: boolean; tab: boolean; hits: Map<number, SegHits> | null; now: number;
  acts: React.ReactNode; underMark?: (m: Mark, i: number) => React.ReactNode;
  on: React.RefObject<RowOn | null>;
}
interface RowOn { press(i: number): void; key(e: React.KeyboardEvent, i: number): void; mark(t: number): void; close(i: number): void; focus(i: number): void }

/** one row (a passage or a line), with the chapter headings that open it */
const Row = memo(function Row({ uid, row, segs, marks, markIds, here, open, tab, hits, now, acts, underMark, on }: RowProps) {
  const caps: React.ReactNode[] = [];
  for (let s = row.first; s <= row.last; s++) {
    if (s > row.first) caps.push(" ");
    caps.push(<Caption key={s} g={segs[s]} hits={hits?.get(s)} now={now} lead={s === row.first} />);
  }
  return (
    <>
      {markIds.map((mi) => (
        <div className="tr-mark" key={`m${mi}`}>
          <button className="tr-t" type="button" tabIndex={-1} aria-label={`${clock(marks[mi].t)}, go to ${marks[mi].title}`} onClick={() => on.current?.mark(marks[mi].t)}>
            <time dateTime={isoDuration(marks[mi].t)}>{clock(marks[mi].t)}</time>
          </button>
          <h3 id={`${uid}-m${mi}`}>{marks[mi].title}</h3>
          {underMark ? <div className="tr-under">{underMark(marks[mi], mi)}</div> : null}
        </div>
      ))}
      <div className={here ? "tr-row here" : "tr-row"} aria-current={here ? "true" : undefined} id={`${uid}-r${row.i}`} data-t={row.t}>
        <button className="tr-t" type="button" id={`${uid}-b${row.i}`} tabIndex={tab ? 0 : -1} aria-expanded={open} aria-controls={`${uid}-a${row.i}`}
          aria-label={`${clock(row.t)}, what to do from here`} onClick={() => on.current?.press(row.i)} onKeyDown={(e) => on.current?.key(e, row.i)}
          onFocus={() => on.current?.focus(row.i)}>
          <time dateTime={isoDuration(row.t)}>{clock(row.t)}</time>
        </button>
        <p className="tr-p">{here ? <span className="sr-only">Now: </span> : null}{caps}</p>
        <div className="tr-acts no-read" id={`${uid}-a${row.i}`} hidden={!open}
          onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); on.current?.close(row.i); } }}>{open ? acts : null}</div>
      </div>
    </>
  );
});

export function Transcript(p: {
  segs: Seg[]; marks?: Mark[];
  /** the region's name: "Captions, with times" */
  label: string;
  view?: View;
  onView?: (v: View) => void;
  /** the time in focus, seconds (controlled); null for none */
  t: number | null;
  /** why the page last moved t, when the move did not come from this component: "go" (a chapter list's press, a typed
   *  time) scrolls to the row and focuses its time; anything else, or nothing (?t= on load), only scrolls */
  tWhy?: TranscriptWhy | null;
  onTime: (t: number, why: TranscriptWhy) => void;
  /** what is being found (controlled, so a link's ?q= drives it) */
  q: string; onFind: (q: string) => void;
  /** the recording's length in seconds: the strip's end, and where following stops */
  length: number;
  /** the source at a time (an outbound link), and what to call it ("Open the recording") */
  sourceAt?: (t: number) => string;
  sourceLabel?: string;
  /** this page at a time, for Link to here */
  hereAt?: (t: number) => string;
  /** what a quote says it came from (lib/transcript quote) */
  cite: Cite;
  /** offer Follow along (default true) */
  follow?: boolean;
  /** under a chapter heading, such as a model's note on it, collapsed */
  underMark?: (m: Mark, i: number) => React.ReactNode;
  /** more buttons for the bar (a page's Save as) */
  bar?: React.ReactNode;
}) {
  const { segs, t, onTime, q, onFind, length, sourceAt, hereAt, cite } = p;
  const marks = useMemo(() => p.marks ?? [], [p.marks]);
  const uid = "tr" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const [ownView, setOwnView] = useState<View>("passages");
  const view = p.view ?? ownView;
  const setView = (v: View) => { if (p.onView) p.onView(v); else setOwnView(v); };

  // the rows: passages, or a row a caption; which chapter headings open each
  const ps = useMemo(() => passages(segs, marks), [segs, marks]);
  const lines = useMemo(() => passages(segs, marks, { every: 0, most: 0 }), [segs, marks]);
  const rows = view === "lines" ? lines : ps;
  const marksOf = useMemo(() => {
    const m = new Map<number, number[]>();
    marks.map((x, i) => ({ x, i })).sort((a, b) => a.x.t - b.x.t).forEach(({ x, i }) => {
      const s = markSeg(segs, x.t);
      const r = s < segs.length ? passageAt(rows, s) : -1;
      if (r >= 0) m.set(r, [...(m.get(r) ?? []), i]);
    });
    return m;
  }, [marks, segs, rows]);
  const here = t == null ? -1 : rowAt(segs, rows, marks, t);

  // finding
  const hits = useMemo<Hit[]>(() => findIn(segs, q), [segs, q]);
  const [cur, setCur] = useState<{ q: string; i: number }>({ q: "", i: -1 });
  const hit = cur.q === q ? cur.i : -1;
  // a new phrase starts again from its first hit, even one typed again after another
  useEffect(() => setCur((c) => (c.q === q ? c : { q: "", i: -1 })), [q]);
  const bySeg = useMemo(() => {
    if (!hits.length) return null;
    const m = new Map<number, SegHits>();
    for (const h of hits) for (const pc of h.pieces) { const l = m.get(pc.seg); if (l) l.push({ n: h.n, at: pc.at }); else m.set(pc.seg, [{ n: h.n, at: pc.at }]); }
    return m;
  }, [hits]);
  const rowsWithHits = useMemo(() => {
    const out = new Map<number, Map<number, SegHits>>();
    if (!bySeg) return out;
    for (const [s, l] of bySeg) { const r = passageAt(rows, s); if (r < 0) continue; let m = out.get(r); if (!m) out.set(r, (m = new Map())); m.set(s, l); }
    return out;
  }, [bySeg, rows]);
  const nowHit = hit >= 0 ? hits[hit] : null;
  const nowRows = useMemo(() => new Set(nowHit ? nowHit.pieces.map((pc) => passageAt(rows, pc.seg)) : []), [nowHit, rows]);
  const [findSaid, setFindSaid] = useState("");
  // the count is said once typing settles; stepping to a hit first cancels it, so the hit's place is what is heard
  const countTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    if (!q.trim()) { setFindSaid(""); return; }
    countTimer.current = setTimeout(() => setFindSaid(hits.length ? `${hits.length} ${hits.length === 1 ? "hit" : "hits"} for ${q.trim()}.` : `No hits for ${q.trim()}.`), 500);
    return () => clearTimeout(countTimer.current);
  }, [q, hits]);

  // the time in focus: why it last moved, so a jump ("go") scrolls and focuses, following does neither unless it must,
  // and a time set by the page (tWhy null, such as ?t= on load) only scrolls, leaving focus where it is
  const why = useRef<TranscriptWhy | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const go = useCallback((x: number, w: TranscriptWhy) => { why.current = w; onTime(x, w); }, [onTime]);
  const rowEl = (i: number) => document.getElementById(`${uid}-r${i}`);
  const center = (el: Element | null) => el?.scrollIntoView({ block: "center", behavior: reduced() ? "auto" : "smooth" });

  // following along
  const [fol, setFol] = useState<{ paused: boolean; rate: number } | null>(null);
  const fclock = useRef({ t0: 0, p0: 0, rate: 1, paused: false });
  const [away, setAway] = useState(false);
  const userAt = useRef(0);
  const [chapterSaid, setChapterSaid] = useState("");
  const saidMark = useRef(-1);
  const nowSpan = useRef<HTMLSpanElement>(null);
  const lock = useRef<{ release(): Promise<void> } | null>(null);

  const lastT = useRef<number | null>(null);
  useEffect(() => {
    const own = why.current;
    why.current = null;
    if (own == null && t === lastT.current) return;   // the view changed, not the time
    const w = own ?? p.tWhy ?? null;
    lastT.current = t;
    if (t == null || here < 0 || w === "press" || w === "find") return;
    const el = rowEl(here);
    if (!el) return;
    if (w === "follow") {
      if (performance.now() - userAt.current < 4000) { setAway(true); return; }
      setAway(false);
      if (reduced()) { const b = el.getBoundingClientRect(); if (b.bottom < 0 || b.top > innerHeight) el.scrollIntoView({ block: "center", behavior: "auto" }); }
      else center(el);
      return;
    }
    center(el);
    if (w === "go") el.querySelector<HTMLElement>("button.tr-t")?.focus({ preventScroll: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, here]);

  // the current hit: in view, in the middle
  useEffect(() => {
    if (hit < 0) return;
    center(body.current?.querySelector(`mark.tr-hit[data-n="${hit + 1}"]`) ?? null);
  }, [hit, q]);

  const step = (by: 1 | -1) => {
    if (!hits.length) return;
    const i = hit < 0 ? (by > 0 ? 0 : hits.length - 1) : (hit + by + hits.length) % hits.length;
    clearTimeout(countTimer.current);
    setCur({ q, i });
    setFindSaid(`Hit ${i + 1} of ${hits.length}, at ${clock(hits[i].t)}.`);
    go(hits[i].t, "find");
  };

  // the strip: words a minute, or hits a minute while finding; it follows the time without firing
  const strip = useRef<HTMLElement & { data: unknown; index: number }>(null);
  const bins = useMemo(() => perBucket(segs, length, 60, q.trim() ? hits : null), [segs, length, q, hits]);
  useEffect(() => { if (strip.current) { strip.current.data = bins; if (t != null) strip.current.index = Math.floor(t / 60); } }, [bins]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (strip.current && t != null) strip.current.index = Math.floor(t / 60); }, [t]);

  // a row's actions, one row open at a time; the time buttons are one tab stop
  const [open, setOpen] = useState(-1);
  const [rove, setRove] = useState<number | null>(null);
  const tabRow = rove ?? (here >= 0 ? here : 0);
  const [said, setSaid] = useState("");
  const [fallback, setFallback] = useState<string | null>(null);
  const copy = (text: string, done: string) => {
    setFallback(null);
    const w = navigator.clipboard?.writeText ? navigator.clipboard.writeText(text) : Promise.reject(new Error("no clipboard"));
    w.then(() => setSaid(done), () => { setFallback(text); setSaid("This browser would not copy it. It is selected below."); });
  };
  const link = sourceAt ?? hereAt ?? (() => "");
  const quoteRow = (r: Passage) => copy(quote(textOf(segs, r.first, r.last), r.t, { ...cite, link }), `Quote copied, from ${clock(r.t)}.`);

  // a selection inside the captions quotes just that, from the first caption it touches
  const [sel, setSel] = useState<{ at: number; text: string } | null>(null);
  useEffect(() => {
    const on = () => {
      const s = getSelection(), b = body.current;
      if (!s || s.isCollapsed || !b || !s.anchorNode || !s.focusNode || !b.contains(s.anchorNode) || !b.contains(s.focusNode)) { setSel((x) => (x ? null : x)); return; }
      const first = [...b.querySelectorAll<HTMLElement>("[data-s]")].find((el) => s.containsNode(el, true));
      // the words of the captions selected, from the caption spans alone: no times, headings, "Now:" or speaker marks
      const said: string[] = [];
      for (let k = 0; k < s.rangeCount; k++) {
        const r = s.getRangeAt(k), frag = r.cloneContents();
        frag.querySelectorAll(".tr-turn").forEach((el) => el.replaceWith(" "));
        frag.querySelectorAll(".sr-only, [aria-hidden='true']").forEach((el) => el.remove());
        const spans = [...frag.querySelectorAll<HTMLElement>("[data-s]")];
        if (spans.length) said.push(...spans.map((el) => el.textContent ?? ""));
        else {
          const at = r.commonAncestorContainer, el = at instanceof Element ? at : at.parentElement;
          if (el?.closest("[data-s]") && !el.closest(".tr-turn")) said.push(frag.textContent ?? "");
        }
      }
      const text = said.join(" ").replace(/\s+/g, " ").trim();
      // a selection in the body with no caption words in it (a chapter heading, a row's actions) quotes nothing
      setSel(first && text ? { at: Number(first.dataset.s), text } : null);
    };
    document.addEventListener("selectionchange", on);
    return () => document.removeEventListener("selectionchange", on);
  }, []);
  const quoteBar = () => {
    if (sel) { copy(quote(sel.text, sel.at, { ...cite, link }), `Quote copied, from ${clock(sel.at)}.`); return; }
    const r = rows[here >= 0 ? here : 0];
    if (r) quoteRow(r);
  };

  // following: a clock at the recording's pace, read from performance.now() four times a second; state changes only
  // when the passage does
  const followNow = () => { const c = fclock.current; return c.paused ? c.t0 : c.t0 + ((performance.now() - c.p0) / 1000) * c.rate; };
  // each request has a number: one that resolves after a newer request, a pause or a stop is let go at once
  const lockGen = useRef(0);
  const unlock = () => { lockGen.current++; lock.current?.release().catch(() => {}); lock.current = null; };
  const wake = () => {
    unlock();
    const wl = (navigator as Navigator & { wakeLock?: { request(k: "screen"): Promise<{ release(): Promise<void> }> } }).wakeLock;
    if (!wl || document.visibilityState !== "visible") return;
    const gen = lockGen.current;
    wl.request("screen").then((l) => { if (gen === lockGen.current) lock.current = l; else l.release().catch(() => {}); }, () => {});
  };
  const startFollow = (from: number) => {
    fclock.current = { t0: Math.max(0, Math.min(length, from)), p0: performance.now(), rate: fol?.rate ?? 1, paused: false };
    saidMark.current = -1;
    userAt.current = 0;
    setOpen(-1);
    setFol({ paused: false, rate: fclock.current.rate });
    setSaid("");
    wake();
    go(fclock.current.t0, "follow");
  };
  const reset = (to: number, patch: Partial<{ paused: boolean; rate: number }> = {}) => {
    const c = fclock.current;
    fclock.current = { ...c, ...patch, t0: Math.max(0, Math.min(length, to)), p0: performance.now() };
    setFol((f) => (f ? { ...f, ...patch } : f));
    go(fclock.current.t0, "follow");
  };
  const stopFollow = (words = "") => { setFol(null); setAway(false); unlock(); if (words) setSaid(words); };
  const live = useRef({ rows, segs, marksOf, marks, here, length, go });
  live.current = { rows, segs, marksOf, marks, here, length, go };
  useEffect(() => {
    if (!fol || fol.paused) return;
    const tick = () => {
      const L = live.current, x = followNow();
      if (nowSpan.current) nowSpan.current.textContent = clock(x);
      if (x >= L.length) { stopFollow("End of the recording."); return; }
      const r = rowAt(L.segs, L.rows, L.marks, x);
      if (r === L.here || r < 0) return;
      const ms = L.marksOf.get(r);
      if (ms?.length && saidMark.current !== ms[ms.length - 1]) {
        const mi = ms[ms.length - 1];
        saidMark.current = mi;
        setChapterSaid(`Chapter: ${L.marks[mi].title}, at ${clock(L.marks[mi].t)}.`);
      }
      L.go(x, "follow");
    };
    const iv = setInterval(tick, 250);
    const user = () => { userAt.current = performance.now(); };
    const hide = () => { if (document.visibilityState === "hidden") unlock(); else if (!lock.current) wake(); };
    addEventListener("wheel", user, { passive: true });
    addEventListener("touchmove", user, { passive: true });
    document.addEventListener("visibilitychange", hide);
    return () => { clearInterval(iv); removeEventListener("wheel", user); removeEventListener("touchmove", user); document.removeEventListener("visibilitychange", hide); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fol]);
  useEffect(() => () => unlock(), []);

  const acts = (r: Passage) => (
    <>
      {sourceAt ? <a className="btn quiet" href={sourceAt(Math.floor(r.t))} target="_blank" rel="noopener noreferrer">{p.sourceLabel ?? "Open the source"} at {clock(r.t)}</a> : null}
      <button className="btn quiet" type="button" onClick={() => quoteRow(r)}>Quote this passage</button>
      {hereAt ? <button className="btn quiet" type="button" onClick={() => copy(hereAt(Math.floor(r.t)), `Link copied, to ${clock(r.t)}.`)}>Link to here</button> : null}
      {p.follow !== false ? <button className="btn quiet" type="button" onClick={() => startFollow(r.t)}>Follow along from here</button> : null}
    </>
  );
  const on = useRef<RowOn | null>(null);
  on.current = {
    press: (i) => { setOpen((o) => (o === i ? -1 : i)); setRove(i); go(rows[i].t, "press"); },
    mark: (x) => go(x, "go"),
    close: (i) => { setOpen(-1); document.getElementById(`${uid}-b${i}`)?.focus(); },
    focus: (i) => setRove(i),
    key: (e, i) => {
      const to = ({ ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: rows.length - 1 } as Record<string, number>)[e.key];
      if (e.key === "Escape" && open === i) { e.preventDefault(); setOpen(-1); return; }
      if (to === undefined) return;
      e.preventDefault();
      const j = Math.max(0, Math.min(rows.length - 1, to));
      setRove(j);
      const b = document.getElementById(`${uid}-b${j}`);
      b?.focus({ preventScroll: true });
      b?.scrollIntoView({ block: "nearest", behavior: "auto" });
    },
  };

  const count = !q.trim() ? "" : !hits.length ? "No hits" : hit < 0 ? `${hits.length} ${hits.length === 1 ? "hit" : "hits"}` : `${hit + 1} of ${hits.length}`;
  const [chap, setChap] = useState(false);
  const focusT = t ?? 0;

  return (
    <section className="transcript" aria-label={p.label}>
      <div className="seg" role="group" aria-label="Show as">
        <button type="button" aria-pressed={view === "passages"} onClick={() => { setView("passages"); setOpen(-1); setRove(null); }}>Passages</button>
        <button type="button" aria-pressed={view === "lines"} onClick={() => { setView("lines"); setOpen(-1); setRove(null); }}>Lines</button>
      </div>
      <form className="tr-find controls" role="search" onSubmit={(e) => e.preventDefault()}>
        <label className="ctl"><span>Find in the captions</span>
          <input type="search" enterKeyHint="next" value={q} autoComplete="off" spellCheck={false}
            onChange={(e) => onFind(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
              else if (e.key === "Escape" && q) { e.preventDefault(); onFind(""); }
            }} /></label>
        <span className="tr-count" aria-hidden="true">{count}</span>
        <button className="btn quiet" type="button" aria-label="Previous hit" disabled={!hits.length} onClick={() => step(-1)}>‹</button>
        <button className="btn quiet" type="button" aria-label="Next hit" disabled={!hits.length} onClick={() => step(1)}>›</button>
        <p className="sr-only" role="status">{findSaid}</p>
      </form>
      <tc-scrub ref={strip} format="clock" bin="60" end={String(Math.ceil(length))} page="5" label="Where in the recording"
        one={q.trim() ? "hit" : "word"} many={q.trim() ? "hits" : "words"} oninput={(e) => go(Number(e.detail.t), "scrub")}></tc-scrub>
      {p.follow !== false && !fol ? <p className="tr-hint no-read">Start the recording at {clock(focusT)} where it plays, then press Follow along.</p> : null}
      <div className="tr-body" ref={body}>
        {rows.map((r) => (
          <Row key={`${view}-${r.i}`} uid={uid} row={r} segs={segs} marks={marks} markIds={marksOf.get(r.i) ?? NONE} here={r.i === here}
            open={open === r.i} tab={r.i === tabRow} hits={rowsWithHits.get(r.i) ?? null} now={nowRows.has(r.i) && nowHit ? nowHit.n : 0}
            acts={open === r.i ? acts(r) : null} underMark={p.underMark} on={on} />
        ))}
      </div>
      <div className="tr-bar no-read">
        {fol ? (
          <>
            <button className="btn quiet" type="button" onClick={() => { if (fol.paused) { wake(); reset(fclock.current.t0, { paused: false }); } else { unlock(); reset(followNow(), { paused: true }); } }}>{fol.paused ? "Go on" : "Pause"}</button>
            <span className="tr-now" ref={nowSpan}>{clock(focusT)}</span>
            <button className="btn quiet" type="button" onClick={() => reset(followNow() - 5)}>Back 5 s</button>
            <button className="btn quiet" type="button" onClick={() => reset(followNow() + 5)}>Ahead 5 s</button>
            <div className="seg" role="group" aria-label="How fast">
              {SPEEDS.map((s) => <button key={s} type="button" aria-pressed={fol.rate === s} onClick={() => reset(followNow(), { rate: s })}>{s}x</button>)}
            </div>
            <button className="btn quiet" type="button" onClick={() => stopFollow()}>Stop</button>
            {away && here >= 0 ? <button className="btn quiet" type="button" onClick={() => { userAt.current = 0; setAway(false); center(rowEl(here)); }}>Back to {clock(rows[here].t)}</button> : null}
          </>
        ) : (
          <>
            {p.follow !== false ? <button className="btn quiet" type="button" onClick={() => startFollow(focusT)}>Follow along</button> : null}
            <button className="btn quiet" type="button" onClick={quoteBar}>{sel ? `Quote from ${clock(sel.at)}` : "Quote"}</button>
            {marks.length ? <button className="btn quiet" type="button" aria-expanded={chap} onClick={() => setChap(!chap)}>Chapters</button> : null}
            {p.bar}
          </>
        )}
        <p className="tr-said" role="status">{said}</p>
        {fallback != null ? <textarea className="tr-copy" readOnly value={fallback} aria-label="The text to copy, selected" ref={(el) => { el?.select(); }} /> : null}
        {fallback != null ? <p className="note">Copy it with your device's copy.</p> : null}
        {chap && !fol ? <TranscriptChapters marks={marks} t={t} onTime={(x) => { setChap(false); go(x, "go"); }} title="" /> : null}
      </div>
      <p className="sr-only" role="status" aria-live="polite">{chapterSaid}</p>
    </section>
  );
}
const NONE: number[] = [];

/** The chapters as a list (the current one marked), with "Go to a time" under them. */
export function TranscriptChapters(p: {
  marks: Mark[]; t: number | null; onTime: (t: number, why: "go") => void;
  /** offer "Go to a time" (default true) */
  go?: boolean;
  /** beside the heading, such as StatusTag kind="model" */
  tag?: React.ReactNode;
  /** the heading; "" for none (default "Chapters") */
  title?: string;
}) {
  const order = useMemo(() => p.marks.map((m, i) => ({ m, i })).sort((a, b) => a.m.t - b.m.t), [p.marks]);
  let cur = -1;
  if (p.t != null) for (const { m, i } of order) if (m.t <= p.t) cur = i;
  const [typed, setTyped] = useState("");
  const [bad, setBad] = useState(false);
  const id = "trc" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const title = p.title ?? "Chapters";
  return (
    <nav className="tr-chapters" aria-label="Chapters">
      {title || p.tag ? <div className="tr-ch-head">{title ? <h3>{title}</h3> : null}{p.tag}</div> : null}
      <ol>
        {order.map(({ m, i }) => (
          <li key={i}>
            <button type="button" className="tr-ch" aria-current={i === cur ? "true" : undefined} onClick={() => p.onTime(m.t, "go")}>
              <time dateTime={isoDuration(m.t)}>{clock(m.t)}</time> <span>{m.title}</span>
            </button>
          </li>
        ))}
      </ol>
      {p.go !== false ? (
        <form className="tr-go controls" onSubmit={(e) => {
          e.preventDefault();
          const s = parseClock(typed);
          if (s == null) { setBad(true); return; }
          setBad(false);
          p.onTime(s, "go");
        }}>
          <label className="ctl"><span>Go to a time</span>
            <input type="text" inputMode="text" value={typed} placeholder="2:04" aria-invalid={bad || undefined} aria-describedby={`${id}-bad`}
              onChange={(e) => { setTyped(e.target.value); if (bad) setBad(false); }} /></label>
          <button className="btn quiet" type="submit">Go</button>
          <p className="tr-bad" id={`${id}-bad`} role="status">{bad ? "Write a time like 2:04." : ""}</p>
        </form>
      ) : null}
    </nav>
  );
}
