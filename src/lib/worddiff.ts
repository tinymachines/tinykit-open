// Two texts word by word, for components/WordDiff: `side(text)` cuts a text into its words and where each paragraph
// starts (a blank line between paragraphs); `diffWords(a, b)` gives the runs that are the same, taken out, put in or
// replaced, as difflib's opcodes are. The longest common run of words is found by dynamic programming over the two
// sides, so it is for a chapter, not a book: past `limit` words a side the whole is one replace.
export interface DiffSide { words: string[]; blocks: number[] }
export interface Op { tag: "equal" | "insert" | "delete" | "replace"; was: [number, number]; now: [number, number] }

export function side(text: string): DiffSide {
  const words: string[] = [], blocks: number[] = [];
  for (const para of text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)) {
    blocks.push(words.length);
    words.push(...para.split(/\s+/).filter(Boolean));
  }
  return { words, blocks };
}

export function diffWords(a: string[], b: string[], limit = 3000): Op[] {
  const n = a.length, m = b.length;
  if (n > limit || m > limit) return n || m ? [{ tag: "replace", was: [0, n], now: [0, m] }] : [];
  // L[i][j]: the longest common run of words from a[i..] and b[j..]
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const ops: Op[] = [];
  const push = (tag: Op["tag"], i0: number, i1: number, j0: number, j1: number) => {
    const last = ops[ops.length - 1];
    if (last && last.tag === tag && last.was[1] === i0 && last.now[1] === j0) { last.was[1] = i1; last.now[1] = j1; return; }
    ops.push({ tag, was: [i0, i1], now: [j0, j1] });
  };
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { push("equal", i, i + 1, j, j + 1); i++; j++; }
    else if (j < m && (i === n || L[i][j + 1] >= L[i + 1][j])) { push("insert", i, i, j, j + 1); j++; }
    else { push("delete", i, i + 1, j, j); i++; }
  }
  // a delete next to an insert is a replace, as difflib says it
  const out: Op[] = [];
  for (const o of ops) {
    const last = out[out.length - 1];
    if (last && ((last.tag === "delete" && o.tag === "insert") || (last.tag === "insert" && o.tag === "delete")) && last.was[1] === o.was[0] && last.now[1] === o.now[0]) {
      out[out.length - 1] = { tag: "replace", was: [last.was[0], o.was[1]], now: [last.now[0], o.now[1]] };
    } else out.push(o);
  }
  return out;
}
