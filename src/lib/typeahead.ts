// Matching for a type-ahead (components/TypeAhead), and for any list narrowed as the reader types: a small search
// index over the words each item is known by. Case and accents fold away ("cafe" finds "Café"), and the best matches
// come first: the whole text, then the text's start, then a word's start, then anywhere inside; ties keep the list's
// order. Where it matched is kept, so the matched letters can be marked. From myfw's pickers (SuggestInput,
// ContactPicker), which matched by "contains" alone.
//
//   const index = indexOf(pages, (p) => [p.title, p.path, p.kicker ?? ""]);
//   index.find("the")    // [{ item, rank, field, at: [0, 3] }, ...] best first

/** Lower case, accents and other marks dropped, so a match is about letters, not how they were typed. */
export function fold(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/** Where each of `words` is found in `text`, matched as fold() matches (case and accents ignored), as [start, end)
 *  ranges in the text's own letters, sorted and merged where they touch or overlap: what a page marks in a snippet
 *  ("every word must be there" searches). Folding can change a letter's length (ß is ss, a ligature two letters), so
 *  each folded letter keeps where it came from. Words are folded here; empty ones are skipped. For the marks as nodes,
 *  components/MarkWords. */
export function wordRanges(text: string, words: string[]): [number, number][] {
  const want = [...new Set(words.map((w) => fold(w).trim()).filter(Boolean))];
  if (!want.length || !text) return [];
  let f = "";
  const from: number[] = [];
  for (let i = 0; i < text.length;) {
    const ch = String.fromCodePoint(text.codePointAt(i)!), g = fold(ch);
    f += g;
    for (let k = 0; k < g.length; k++) from.push(i);
    i += ch.length;
  }
  from.push(text.length);
  const spans: [number, number][] = [];
  for (const w of want) {
    for (let at = f.indexOf(w); at >= 0; at = f.indexOf(w, at + w.length)) {
      // the end is the start of the letter after the match (a folded letter that grew keeps its whole letter)
      let e = at + w.length;
      while (e < f.length && from[e] === from[e - 1]) e++;
      spans.push([from[at], from[e]]);
    }
  }
  spans.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const out: [number, number][] = [];
  for (const [a, b] of spans) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

export interface Match<T> {
  item: T;
  /** 0 the whole text, 1 its start, 2 a word's start, 3 inside a word */
  rank: 0 | 1 | 2 | 3;
  /** which of the item's texts matched (0 is the one shown) */
  field: number;
  /** where in that text, [start, end), in the text as written */
  at: [number, number];
}

export interface Index<T> {
  /** the matches for what was typed, best first, at most `limit`; everything, in order, for an empty query */
  find(query: string, limit?: number): Match<T>[];
  size: number;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** An index over items, each known by one or more texts (the first is the one shown). Build it once per list. */
export function indexOf<T>(items: readonly T[], texts: (item: T) => string[]): Index<T> {
  // folding can change a text's length (a decomposed letter), so each folded letter keeps where it came from
  const rows = items.map((item) => texts(item).map((t) => {
    let f = "", from: number[] = [];
    [...t].forEach((ch, i) => { const g = fold(ch); f += g; from = from.concat(Array(g.length).fill(i)); });
    from.push(t.length);
    return { t, f, from };
  }));
  return {
    size: items.length,
    find(query, limit = Infinity) {
      const q = fold(query.trim());
      if (!q) return items.slice(0, limit).map((item) => ({ item, rank: 3, field: 0, at: [0, 0] }));
      const out: (Match<T> & { n: number })[] = [];
      rows.forEach((fields, n) => {
        let best: Match<T> | null = null;
        fields.forEach(({ f, from }, field) => {
          const i = f.indexOf(q);
          if (i < 0) {
            // several words typed, each the start of a word in any order ("you fi" finds "Your files"): inside, ranked last
            const ws = q.split(/\s+/).filter(Boolean);
            if (ws.length < 2 || best) return;
            const at = ws.map((w) => f.search(new RegExp(`(?<![\\p{L}\\p{N}])${esc(w)}`, "u")));
            if (at.some((x) => x < 0)) return;
            best = { item: items[n], rank: 3, field, at: [from[at[0]], from[at[0] + ws[0].length - 1] + 1] };
            return;
          }
          let k = i, rank: Match<T>["rank"] = f === q ? 0 : i === 0 ? 1 : /[\p{L}\p{N}]/u.test(f[i - 1]) ? 3 : 2;
          // a word's start beats an earlier match inside a word ("art" in "start, art")
          if (rank === 3) { const w = f.search(new RegExp(`(?<![\\p{L}\\p{N}])${esc(q)}`, "u")); if (w >= 0) { k = w; rank = 2; } }
          if (!best || rank < best.rank) best = { item: items[n], rank, field, at: [from[k], from[k + q.length - 1] + 1] };
        });
        if (best) out.push({ ...(best as Match<T>), n });
      });
      out.sort((a, b) => a.rank - b.rank || a.n - b.n);
      return out.slice(0, limit).map(({ item, rank, field, at }) => ({ item, rank, field, at }));
    },
  };
}
