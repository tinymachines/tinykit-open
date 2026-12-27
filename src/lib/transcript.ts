// Timed text: a recording's captions, each with its start and how long it shows, read as passages, found in, quoted
// with where it came from, and written out as a subtitle file, plain text or Markdown. Pure functions: no DOM,
// nothing read from the app, so an app's check can import them in Bun and compare what a page shows with what they
// make. components/Transcript shows them. First for a recording's captions.
//   const segs = fromCaptions(result.raw_transcript);     [{ text, start, duration }] as a service gives them
//   const ps = passages(segs, marks);                     a new passage at each chapter, else about every 30 s
//   findIn(segs, "coastline of britain")                  a phrase, across captions, case and accents ignored
//   toSrt(segs)                                           the service's own .srt, byte for byte
// Captions overlap (rolling automatic captions show a line until the next but one has started), so the caption at a
// time is the last one to start at or before it (segAt), never one whose window holds the time. A chapter opens at
// the caption showing at its time (markSeg), and the row in focus at a time is rowAt's, so the two agree.
import { clock, srtTime } from "./clock";
import { fold } from "./typeahead";

/** one caption: its start in seconds, how long it shows, and its words as given */
export interface Seg { t: number; d: number; text: string }
/** a chapter, or any timed heading */
export interface Mark { t: number; title: string; note?: string }
/** a run of captions read together: its number, start, end (the latest a caption in it shows), the first and last
 *  caption's index, and the mark that opens it, if one does */
export interface Passage { i: number; t: number; end: number; first: number; last: number; mark?: number }
/** a phrase found: its number from 1, the time of the caption it starts in, and where it lies in each caption it
 *  touches, [start, end) in the caption's text as written */
export interface Hit { n: number; t: number; pieces: { seg: number; at: [number, number] }[] }
/** a caption's text in parts: words, a sound tag ("[music]"), or a change of speaker (">>") */
export type Part = { k: "w"; s: string } | { k: "snd"; s: string } | { k: "turn" };

/** Captions as a service gives them ({ text, start, duration }), kept in the source's order; nothing dropped. */
export function fromCaptions(raw: { text: string; start: number; duration: number }[]): Seg[] {
  return raw.map((c) => ({ t: Number(c.start) || 0, d: Number(c.duration) || 0, text: String(c.text ?? "") }));
}

/** The caption at a time: the last to start at or before `t` (a binary search over starts in order); -1 before the first. */
export function segAt(segs: Seg[], t: number): number {
  let lo = 0, hi = segs.length - 1, at = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (segs[mid].t <= t) { at = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return at;
}

/** The passage holding a caption; -1 for none. */
export function passageAt(ps: Passage[], seg: number): number {
  if (seg < 0 || !ps.length) return -1;
  let lo = 0, hi = ps.length - 1, at = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (ps[mid].first <= seg) { at = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return at >= 0 && seg <= ps[at].last ? at : -1;
}

/**
 * The caption a mark (or any heading at a time) opens: the one showing at its time, so a chapter at 0:38 opens at a
 * rolling caption that started at 0:37.92 and still shows. Where none shows (a gap, or before the first caption) it is
 * the next to start. segs.length when none is left.
 */
export function markSeg(segs: Seg[], t: number): number {
  const s = segAt(segs, t);
  if (s < 0) return 0;
  return segs[s].t === t || segs[s].t + segs[s].d > t ? s : s + 1;
}

/**
 * The row (passage) in focus at a time: the one holding the caption at it (segAt), or, when a mark at or before the
 * time opens a later row (a chapter in a gap between captions), that row. So the row in focus and the current
 * chapter (the last mark at or before the time) always agree.
 */
export function rowAt(segs: Seg[], ps: Passage[], marks: Mark[], t: number): number {
  let r = passageAt(ps, segAt(segs, t));
  for (const m of marks) {
    if (m.t > t) continue;
    const s = markSeg(segs, m.t);
    if (s < segs.length) r = Math.max(r, passageAt(ps, s));
  }
  return r;
}

/**
 * Captions in passages, the unit a reader reads and quotes. A new passage starts at every mark (at the caption
 * showing at its time, markSeg); otherwise once a passage has run `every` seconds (30) at a caption after one ending a
 * sentence (. ? !), and always once it has run `most` (45). A mark before the first caption opens the first passage.
 */
export function passages(segs: Seg[], marks: Mark[] = [], o: { every?: number; most?: number } = {}): Passage[] {
  const every = o.every ?? 30, most = o.most ?? 45;
  // which caption each mark opens (the one showing at it), in time order
  const opens = new Map<number, number>();
  marks.map((m, i) => ({ m, i })).sort((a, b) => a.m.t - b.m.t).forEach(({ m, i }) => {
    const s = markSeg(segs, m.t);
    if (s < segs.length && !opens.has(s)) opens.set(s, i);
  });
  const out: Passage[] = [];
  let cur: Passage | null = null;
  segs.forEach((g, s) => {
    const ran = cur ? g.t - cur.t : 0;
    const ended = s > 0 && /[.?!]["')\]]*\s*$/.test(segs[s - 1].text);
    if (!cur || opens.has(s) || ran >= most || (ran >= every && ended)) {
      cur = { i: out.length, t: g.t, end: g.t + g.d, first: s, last: s };
      if (opens.has(s)) cur.mark = opens.get(s);
      out.push(cur);
    } else {
      cur.last = s;
      cur.end = Math.max(cur.end, g.t + g.d);
    }
  });
  return out;
}

/** a caption's text in parts with where each starts: what parts() gives, and what a page needs to mark a hit in it */
export function partsAt(text: string): (Part & { at: number; to: number })[] {
  const out: (Part & { at: number; to: number })[] = [];
  const re = />>|\[[^\]]*\]/g;
  let last = 0, m: RegExpExecArray | null;
  const words = (a: number, b: number) => {
    const raw = text.slice(a, b), lead = raw.length - raw.trimStart().length, s = raw.trim();
    if (s) out.push({ k: "w", s, at: a + lead, to: a + lead + s.length });
  };
  while ((m = re.exec(text))) {
    words(last, m.index);
    out.push(m[0] === ">>" ? { k: "turn", at: m.index, to: m.index + 2 } : { k: "snd", s: m[0], at: m.index, to: m.index + m[0].length });
    last = m.index + m[0].length;
  }
  words(last, text.length);
  return out;
}

/** A caption's text in parts: ">>" a change of speaker, "[...]" a sound tag, kept as written, the rest words. */
export function parts(text: string): Part[] {
  return partsAt(text).map((p) => (p.k === "turn" ? { k: "turn" } : { k: p.k, s: p.s }));
}

/** The words of captions first to last as one line: changes of speaker dropped, spaces made single. For quoting. */
export function textOf(segs: Seg[], first: number, last: number): string {
  return segs.slice(first, last + 1).map((g) => g.text.replace(/>>/g, " ")).join(" ").replace(/\s+/g, " ").trim();
}

/** each folded letter of the joined captions, and the caption and place in it that it came from (-1 between captions) */
interface Joined { f: string; seg: Int32Array; pos: Int32Array; len: Int32Array }
const joinedCache = new WeakMap<Seg[], Joined>();
function joined(segs: Seg[]): Joined {
  const was = joinedCache.get(segs);
  if (was) return was;
  const f: string[] = [], seg: number[] = [], pos: number[] = [], len: number[] = [];
  let space = true;   // the last letter put down was a space (or nothing yet): runs of space become one
  const gap = (s: number, i: number, n: number) => { if (!space) { f.push(" "); seg.push(s); pos.push(i); len.push(n); space = true; } };
  // only words go in: a sound tag or a change of speaker is a space, so what is found is always what a page marks
  // (lib/transcript partsAt's word parts), and a phrase runs on across a change of speaker or a tag
  segs.forEach((g, s) => {
    gap(-1, 0, 0);
    for (const p of partsAt(g.text)) {
      if (p.k !== "w") { gap(s, p.at, 0); continue; }
      let i = p.at;
      for (const ch of p.s) {
        if (/\s/.test(ch)) gap(s, i, ch.length);
        else { for (const x of fold(ch)) { f.push(x); seg.push(s); pos.push(i); len.push(ch.length); } space = false; }
        i += ch.length;
      }
    }
  });
  const out = { f: f.join(""), seg: Int32Array.from(seg), pos: Int32Array.from(pos), len: Int32Array.from(len) };
  joinedCache.set(segs, out);
  return out;
}

/**
 * A phrase in the captions: case and accents folded away (lib/typeahead's fold), spaces made single, matched over
 * the captions joined, so a phrase across two captions is one hit marked in both. Hits do not overlap. Linear.
 */
export function findIn(segs: Seg[], q: string): Hit[] {
  const want = fold(q).replace(/\s+/g, " ").trim();
  if (!want) return [];
  const j = joined(segs), out: Hit[] = [];
  for (let a = j.f.indexOf(want); a >= 0; a = j.f.indexOf(want, a + want.length)) {
    const b = a + want.length, pieces: Hit["pieces"] = [];
    for (let x = a; x < b; x++) {
      const s = j.seg[x];
      if (s < 0) continue;
      const end = j.pos[x] + j.len[x], p = pieces[pieces.length - 1];
      if (p && p.seg === s) p.at[1] = Math.max(p.at[1], end);
      else pieces.push({ seg: s, at: [j.pos[x], end] });
    }
    if (pieces.length) out.push({ n: out.length + 1, t: segs[pieces[0].seg].t, pieces });
  }
  return out;
}

/** how many words a caption holds: sound tags and changes of speaker are not words */
export const wordsIn = (text: string): number =>
  partsAt(text).reduce((n, p) => n + (p.k === "w" ? p.s.split(/\s+/).filter(Boolean).length : 0), 0);

/** Words a bin (or, given hits, hits a bin) from 0 to `end` seconds, for tc-scrub's clock format: [{ t, v }]. */
export function perBucket(segs: Seg[], end: number, bin: number, hits?: Hit[] | null): { t: number; v: number }[] {
  const w = bin > 0 ? bin : 60, n = Math.max(1, Math.ceil(Math.max(end, 0) / w));
  const out = Array.from({ length: n }, (_, i) => ({ t: i * w, v: 0 }));
  const at = (t: number) => Math.max(0, Math.min(n - 1, Math.floor(t / w)));
  if (hits) for (const h of hits) out[at(h.t)].v++;
  else for (const g of segs) out[at(g.t)].v += wordsIn(g.text);
  return out;
}

/**
 * A quote with where it came from, on one line, straight quotes:
 * "words" (By, "Title", 0:38, link; source; got, ref). `by`, `got` and `ref` are left out when not given.
 */
export function quote(text: string, at: number, c: { title: string; by?: string; link: (t: number) => string; source: string; got?: string; ref?: string }): string {
  const words = text.replace(/\s+/g, " ").trim();
  const tail = [c.got, c.ref].filter(Boolean).join(", ");
  return `"${words}" (${c.by ? `${c.by}, ` : ""}"${c.title}", ${clock(at)}, ${c.link(Math.floor(at))}; ${c.source}${tail ? `; ${tail}` : ""})`;
}

/** A SubRip file the way the transcript service writes one: a cue a caption, numbered from 1, its start and start plus
 *  duration (overlaps kept), the text, a blank line. Byte for byte the service's own. */
export function toSrt(segs: Seg[]): string {
  return segs.map((g, i) => `${i + 1}\n${srtTime(g.t)} --> ${srtTime(g.t + g.d)}\n${g.text}\n\n`).join("");
}

/** A passage's text with each change of speaker (">>") inside it starting a new line "» words"; one at the very start
 *  of the passage, or one right after another, starts none. Words and sound tags as textOf gives them. */
export function turnsOf(segs: Seg[], first: number, last: number): string {
  return segs.slice(first, last + 1).map((g) => g.text).join(" ").split(">>")
    .map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n» ");
}

/** Plain text: the head lines, a blank line, then a line a passage, "[m:ss] words". With `turns`, a change of speaker
 *  inside a passage starts a new line "» words" (turnsOf); say so in a head line, since a reader may not know the mark.
 *  Without it, the passage is one line and the changes of speaker are dropped, as before. */
export function toText(segs: Seg[], ps: Passage[], head: string[], o: { turns?: boolean } = {}): string {
  const body = (p: Passage) => (o.turns ? turnsOf(segs, p.first, p.last) : textOf(segs, p.first, p.last));
  return [...head, "", ...ps.map((p) => `[${clock(p.t)}] ${body(p)}`)].join("\n") + "\n";
}

/** Markdown: the title, the head lines, the notes, then the passages under their chapters, each time a link. */
export function toMarkdown(segs: Seg[], ps: Passage[], o: { title: string; link: (t: number) => string; marks?: Mark[]; notes?: string; head: string[] }): string {
  const out = [`# ${o.title}`, "", ...o.head.map((h) => `${h}  `), ""];
  if (o.notes?.trim()) out.push(o.notes.trim(), "");
  const marks = o.marks ?? [];
  for (const p of ps) {
    if (p.mark !== undefined && marks[p.mark]) out.push(`## ${marks[p.mark].title}`, "");
    out.push(`[${clock(p.t)}](${o.link(Math.floor(p.t))}) ${textOf(segs, p.first, p.last)}`, "");
  }
  return out.join("\n");
}

/**
 * For specimens only: real text timed at a stated steady pace (words a minute), cut into captions of about six words
 * that overlap as rolling captions do (each shows until the next one ends). Paragraphs follow on with no gap.
 */
export function timedFrom(paragraphs: string[], wpm = 160): Seg[] {
  const per = 60 / (wpm > 0 ? wpm : 160), out: { t: number; n: number; text: string }[] = [];
  let words = 0;
  for (const para of paragraphs) {
    const ws = para.split(/\s+/).filter(Boolean);
    for (let i = 0; i < ws.length; i += 6) {
      const take = ws.slice(i, ws.length - i <= 8 ? ws.length : i + 6);
      out.push({ t: words * per, n: take.length, text: take.join(" ") });
      words += take.length;
      if (take.length > 6) break;
    }
  }
  const r = (x: number) => Math.round(x * 1000) / 1000;
  return out.map((c, i) => {
    const next = out[i + 1];
    return { t: r(c.t), d: r((next ? next.t + next.n * per : c.t + c.n * per) - c.t), text: c.text };
  });
}
