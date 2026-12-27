// Where a page file says something (the app language v0): the line of each key and each list item, by its path
// ("layout", 2, "panel", 0, "widget"), so `kit gen` can name the file and the line of a fault. The values themselves
// are read by Bun's own YAML reader; this only follows the indentation of keys and dashes beside it, and a path it
// cannot place (a value inside {braces} on one line, say) is said at the line of the nearest thing above it.
export type Path = readonly (string | number)[];

const KEY = /^(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)'|([^\s#:'"{}[\],&*!|>%@`-][^#:]*?|-[^\s#:][^#:]*?))\s*:(?=\s|$)(.*)$/;

/** a key written twice in one map: YAML's reader keeps the last and says nothing */
export interface Twice { key: string; line: number; first: number }

/** the keys of the maps written in {braces} on one line, each group's keys: for a key written twice in one of them */
function flowTwice(line: string, n: number, out: Twice[]) {
  const groups: Map<string, number>[] = [];
  let q = "", word = "", expect = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (q) { if (c === "\\" && q === '"') { word += line[++i] ?? ""; continue; } if (c === q) { q = ""; continue; } word += c; continue; }
    if (c === '"' || c === "'") { q = c; continue; }
    if (c === "#" && (i === 0 || /\s/.test(line[i - 1]!))) break;
    if (c === "{") { groups.push(new Map()); word = ""; expect = true; continue; }
    if (c === "}") { groups.pop(); word = ""; expect = false; continue; }
    if (c === "[") { word = ""; expect = false; continue; }
    if (c === ",") { word = ""; expect = groups.length > 0; continue; }
    if (c === ":" && expect && groups.length && (i + 1 >= line.length || /[\s,}]/.test(line[i + 1]!))) {
      const k = word.trim(), g = groups.at(-1)!;
      if (k) { if (g.has(k)) out.push({ key: k, line: n, first: g.get(k)! }); else g.set(k, n); }
      word = ""; expect = false; continue;
    }
    word += c;
  }
}

/** every key written twice in the same map of a page file (block style, and {braces} on one line) */
export function keysTwice(text: string): Twice[] { return scan(text).twice; }

export function lineMap(text: string): (path: Path) => number {
  const at = scan(text).at;
  const id = (p: Path) => JSON.stringify(p);
  return (path) => {
    for (let k = path.length; k > 0; k--) { const l = at.get(id(path.slice(0, k))); if (l) return l; }
    return 1;
  };
}

function scan(text: string): { at: Map<string, number>; twice: Twice[] } {
  const at = new Map<string, number>(), twice: Twice[] = [];
  const id = (p: Path) => JSON.stringify(p);
  const stack: { indent: number; path: (string | number)[]; seq: boolean }[] = [{ indent: -1, path: [], seq: false }];
  const next = new Map<string, number>();
  let block = -1;   // inside a | or > scalar: the indent of the key that opened it
  text.split("\n").forEach((raw, n) => {
    const line = raw.replace(/\t/g, "  ");
    if (!line.trim()) return;
    let indent = line.length - line.trimStart().length;
    if (block >= 0) { if (indent > block) return; block = -1; }
    let rest = line.trimStart();
    if (rest.startsWith("#") || rest === "---") return;
    if (rest.includes("{")) flowTwice(rest, n + 1, twice);
    for (;;) {
      const dash = rest === "-" || rest.startsWith("- ");
      // a list may sit at its key's own indent ("cols:" then "- a" under it): the key stays open for it
      while (stack.length > 1 && (stack.at(-1)!.indent > indent || (stack.at(-1)!.indent === indent && !(dash && !stack.at(-1)!.seq)))) stack.pop();
      const top = stack.at(-1)!;
      if (dash) {
        const k = id(top.path), i = next.get(k) ?? 0;
        next.set(k, i + 1);
        const path = [...top.path, i];
        at.set(id(path), n + 1);
        stack.push({ indent, path, seq: true });
        const after = rest.slice(1), gap = after.length - after.trimStart().length;
        rest = after.trimStart(); indent += 1 + gap;
        if (!rest || rest.startsWith("#")) return;
        continue;
      }
      const m = KEY.exec(rest);
      if (!m) return;
      // a key in double quotes may be written with YAML's escapes ("\x74", "\u0074"): it is the key they spell
      const key = m[1] !== undefined ? m[1].replace(/\\(?:x([0-9a-fA-F]{2})|u([0-9a-fA-F]{4})|(.))/g, (_, x: string | undefined, u: string | undefined, c: string | undefined) => (x || u ? String.fromCharCode(parseInt(x ?? u!, 16)) : c === "n" ? "\n" : c === "t" ? "\t" : c!))
        : m[2] !== undefined ? m[2].replace(/''/g, "'") : m[3]!.trim();
      const path = [...top.path, key];
      if (at.has(id(path))) twice.push({ key, line: n + 1, first: at.get(id(path))! });
      at.set(id(path), n + 1);
      stack.push({ indent, path, seq: false });
      if (/^\s*[|>][+-]?\d*\s*(#.*)?$/.test(m[4]!)) block = indent;
      return;
    }
  });
  return { at, twice };
}
