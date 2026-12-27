// Two texts side by side, word by word: the earlier on the left, the later on the right, lined up paragraph by
// paragraph; words taken out struck (<del>), words put in underlined (<ins>), in ink with a soft fill behind, so the
// two read apart without colour. Stacked on a phone. A paragraph that did not change is said once, quietly, across
// both columns, and long runs of them fold away behind a button. The words and the runs are data (lib/worddiff:
// side() and diffWords(), or an app's own API in the same shape), so a page fetches and this draws. From an app's
// drafts (src/components/WordDiff.tsx).
import { useMemo, useState } from "react";
import type { DiffSide, Op } from "../lib/worddiff";

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
function blockOf(len: number, starts: number[]): Int32Array { const out = new Int32Array(len); for (let k = 0; k < starts.length; k++) out.fill(k, starts[k], k + 1 < starts.length ? starts[k + 1] : len); return out; }
function changedOn(len: number, ops: Op[], s: "was" | "now"): Uint8Array { const out = new Uint8Array(len); for (const o of ops) if (o.tag !== "equal") out.fill(1, o[s][0], o[s][1]); return out; }

interface Row { a: [number, number]; b: [number, number]; changed: boolean }
function rowsOf(was: DiffSide, now: DiffSide, ops: Op[], outA: Uint8Array, outB: Uint8Array): Row[] {
  const ba = blockOf(was.words.length, was.blocks), bb = blockOf(now.words.length, now.blocks);
  const joined: Row[] = [];
  for (const o of ops) {
    if (o.tag !== "equal") continue;
    for (let k = 0; k < o.was[1] - o.was[0]; k++) {
      const a = ba[o.was[0] + k], b = bb[o.now[0] + k], cur = joined[joined.length - 1];
      if (cur && (a <= cur.a[1] || b <= cur.b[1])) { cur.a[1] = Math.max(cur.a[1], a); cur.b[1] = Math.max(cur.b[1], b); }
      else joined.push({ a: [a, a], b: [b, b], changed: false });
    }
  }
  const rows: Row[] = [];
  let la = -1, lb = -1;
  const gap = (a1: number, b1: number) => { if (a1 > la || b1 > lb) rows.push({ a: [la + 1, a1], b: [lb + 1, b1], changed: true }); };
  for (const r of joined) { gap(r.a[0] - 1, r.b[0] - 1); rows.push(r); la = r.a[1]; lb = r.b[1]; }
  gap(was.blocks.length - 1, now.blocks.length - 1);
  const span = (starts: number[], len: number, [k0, k1]: [number, number]): [number, number] => (k1 < k0 ? [0, 0] : [starts[k0], k1 + 1 < starts.length ? starts[k1 + 1] : len]);
  for (const r of rows) {
    const [a0, a1] = span(was.blocks, was.words.length, r.a), [b0, b1] = span(now.blocks, now.words.length, r.b);
    r.changed = r.changed || outA.subarray(a0, a1).some((x) => x === 1) || outB.subarray(b0, b1).some((x) => x === 1) || r.a[1] - r.a[0] !== r.b[1] - r.b[0];
  }
  return rows;
}

function Words({ words, from, to, marked, Mark }: { words: string[]; from: number; to: number; marked: Uint8Array; Mark: "del" | "ins" }) {
  const runs: { on: boolean; text: string }[] = [];
  for (let i = from; i < to; i++) { const on = marked[i] === 1, last = runs[runs.length - 1]; if (last && last.on === on) last.text += ` ${words[i]}`; else runs.push({ on, text: words[i] }); }
  return <>{runs.map((r, k) => <span key={k}>{k > 0 && " "}{r.on ? <Mark>{r.text}</Mark> : r.text}</span>)}</>;
}
function Blocks({ s, range, marked, Mark }: { s: DiffSide; range: [number, number]; marked: Uint8Array; Mark: "del" | "ins" }) {
  const out = [];
  for (let k = range[0]; k <= range[1]; k++) out.push(<p key={k}><Words words={s.words} from={s.blocks[k]} to={k + 1 < s.blocks.length ? s.blocks[k + 1] : s.words.length} marked={marked} Mark={Mark} /></p>);
  return <>{out}</>;
}

export function WordDiff({ was, now, ops, names, label }: { was: DiffSide; now: DiffSide; ops: Op[]; names: [string, string]; label?: string }) {
  const [shown, setShown] = useState<Set<number>>(new Set());
  const laid = useMemo(() => { const outA = changedOn(was.words.length, ops, "was"), outB = changedOn(now.words.length, ops, "now"); return { outA, outB, rows: rowsOf(was, now, ops, outA, outB) }; }, [was, now, ops]);
  const { outA, outB, rows } = laid;
  const putIn = ops.reduce((a, o) => a + (o.tag === "equal" ? 0 : o.now[1] - o.now[0]), 0), takenOut = ops.reduce((a, o) => a + (o.tag === "equal" ? 0 : o.was[1] - o.was[0]), 0);
  const near = rows.map((r, i) => r.changed || rows[i - 1]?.changed || rows[i + 1]?.changed || i === 0);
  const items: ({ kind: "row"; i: number } | { kind: "fold"; i: number; count: number })[] = [];
  for (let i = 0; i < rows.length; i++) {
    if (near[i] || shown.has(i)) { items.push({ kind: "row", i }); continue; }
    let j = i; while (j < rows.length && !near[j]) j++;
    if (j - i === 1) { items.push({ kind: "row", i }); continue; }
    items.push({ kind: "fold", i, count: j - i }); i = j - 1;
  }
  const open = (i: number, count: number) => setShown((s) => { const t = new Set(s); for (let k = i; k < i + count; k++) t.add(k); return t; });
  const [a, b] = names;
  return (
    <section className="word-diff" data-k="word-diff" aria-label={label ?? `${a} beside ${b}`}>
      <p className="wd-says">{putIn || takenOut ? `${plural(putIn, "word")} put in, ${takenOut.toLocaleString("en-US")} taken out` : "The same words"}.</p>
      <p className="src wd-key"><del>struck</del> taken out · <ins>underlined</ins> put in</p>
      <div className="wd-head" aria-hidden="true"><span>{a}</span><span>{b}</span></div>
      <div className="wd-rows">
        {items.map((it) => {
          if (it.kind === "fold") return <p key={`f${it.i}`} className="wd-fold"><button type="button" className="btn quiet" onClick={() => open(it.i, it.count)}>{plural(it.count, "paragraph")} the same: show them</button></p>;
          const r = rows[it.i];
          if (!r.changed) return <div key={it.i} className="wd-row is-same"><div className="wd-cell"><Blocks s={now} range={r.b} marked={outB} Mark="ins" /></div></div>;
          return (
            <div key={it.i} className="wd-row is-changed">
              <div className="wd-cell"><span className="wd-side">{a}</span>{r.a[1] >= r.a[0] ? <Blocks s={was} range={r.a} marked={outA} Mark="del" /> : <p className="wd-none">Not in {a}.</p>}</div>
              <div className="wd-cell"><span className="wd-side">{b}</span>{r.b[1] >= r.b[0] ? <Blocks s={now} range={r.b} marked={outB} Mark="ins" /> : <p className="wd-none">Not in {b}.</p>}</div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
