// The kit's optional peers (package.json peerDependenciesMeta: marked, maplibre-gl) are imported only by the files
// that are theirs. Any other file that reaches one makes every app that imports it install the peer: v0.3.241 to
// v0.3.253 had the zoo import the Markdown editor, so an app that mounts the zoo without marked failed its typecheck.
// This walks every import of every source file and holds the set that reaches a peer.
import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const SRC = resolve(import.meta.dir, "../src");
const PEERS = Object.keys((JSON.parse(readFileSync(resolve(import.meta.dir, "../package.json"), "utf8")) as { peerDependenciesMeta: Record<string, { optional?: boolean }> }).peerDependenciesMeta);
// Marked is the kit's own dependency now (the compiler reads prose with it), so every app has it. Which files reach
// it is still held here, with the optional peers: a file that reaches it puts the Markdown reader in the bytes of
// every app that imports that file, and a page that draws no Markdown should ship none of it.
const HELD = [...PEERS, "marked"];

const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) && !f.endsWith(".d.ts") ? [p] : []; });
/** every module a file names: import and export from, a bare import, a dynamic import (tsc reads the types of each) */
const named = (text: string) => [...text.matchAll(/(?:^|[\s;])(?:import|export)\s+(?:type\s+)?(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g)].map((m) => m[1] ?? m[2]!);
const at = (from: string, spec: string): string | null => {
  const base = resolve(dirname(from), spec);
  return [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")].find((p) => existsSync(p) && statSync(p).isFile()) ?? null;
};

/** the files of src/ that reach an optional peer, each with the peers it reaches */
export function reaches(): Record<string, string[]> {
  const all = files(SRC), direct = new Map<string, Set<string>>(), uses = new Map<string, string[]>();
  for (const f of all) {
    const specs = named(readFileSync(f, "utf8"));
    direct.set(f, new Set(specs.map((s) => HELD.find((p) => s === p || s.startsWith(`${p}/`))).filter((p): p is string => !!p)));
    uses.set(f, specs.filter((s) => s.startsWith(".")).map((s) => at(f, s.replace(/\?.*$/, ""))).filter((p): p is string => !!p));
  }
  const memo = new Map<string, Set<string>>();
  const walk = (f: string, seen: Set<string>): Set<string> => {
    if (memo.has(f)) return memo.get(f)!;
    if (seen.has(f)) return new Set();
    seen.add(f);
    const out = new Set(direct.get(f) ?? []);
    for (const u of uses.get(f) ?? []) for (const p of walk(u, seen)) out.add(p);
    memo.set(f, out);
    return out;
  };
  const got: Record<string, string[]> = {};
  for (const f of all) { const r = walk(f, new Set()); if (r.size) got[relative(SRC, f)] = [...r].sort(); }
  return got;
}

describe("the kit's optional peers", () => {
  // (this line held marked to be optional too)
  test("maplibre-gl is the optional one; marked is the kit's own", () => {
    expect(PEERS.sort()).toEqual(["maplibre-gl"]);
    expect(HELD.sort()).toEqual(["maplibre-gl", "marked"]);
  });
  test("only the files that are a peer's own reach it: an app imports those knowing it installs the peer", () => {
    expect(reaches()).toEqual({
      "components/Markdown.tsx": ["marked"],
      "components/MarkdownEditor.tsx": ["marked"],
      "components/Notebook.tsx": ["marked"],
      "components/ReadNotebook.tsx": ["marked"],
      "components/StreetMap.tsx": ["maplibre-gl"],
      "lib/glossarymd.ts": ["marked"],
      "lib/maps.ts": ["maplibre-gl"],
      "lib/mdmath.ts": ["marked"],
      "lib/safemd.ts": ["marked"],
    });
  });
  test("the zoo and the widget bench, which any app may mount, reach none", () => {
    const got = reaches();
    for (const p of readdirSync(join(SRC, "pages"))) expect([p, got[`pages/${p}`] ?? []]).toEqual([p, []]);
  });
});
