// `kit check` loads in an app that has none of the kit's optional packages. The command an app runs
// (bin/kit.ts) and everything it loads at its start may name only what every app has: the kit's own dependencies, its
// peers that are not optional, the runtime's own modules, and the tools the kit's starter gives an app. A package an
// app may do without (the kit's optional peers) may be loaded only where it is used, by an import made at that
// moment, never at the top of a file the command loads.
//
// Why: v0.3.283's first full check failed at its starter step with "Cannot find package 'marked'". The compiler's
// reader had begun to load the Markdown reader at its top, the package was an optional peer, and a new app does not
// have one. marked is the kit's own dependency since; this test holds the rule for whatever is optional next.
import { expect, test } from "bun:test";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const kit = join(import.meta.dir, "..");
const pkg = JSON.parse(readFileSync(join(kit, "package.json"), "utf8")) as { dependencies?: Record<string, string>; peerDependencies?: Record<string, string>; peerDependenciesMeta?: Record<string, { optional?: boolean }> };
const optional = Object.entries(pkg.peerDependenciesMeta ?? {}).filter(([, m]) => m.optional).map(([n]) => n);

/** the modules a file loads when it is loaded: `import x from "y"`, `import "y"`, `export ... from "y"`. An import of
 *  types alone is gone before the file runs, and an `import("y")` runs only where its line does: neither counts. */
function loads(file: string): string[] {
  const src = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const out: string[] = [];
  for (const m of src.matchAll(/^\s*(import|export)\s+(type\s+)?([^;'"]*?\sfrom\s+)?["']([^"']+)["']/gm)) { if (!m[2]) out.push(m[4]!); }
  return out;
}
function fileOf(from: string, spec: string): string | null {
  const base = resolve(dirname(from), spec);
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]) if (existsSync(c) && statSync(c).isFile()) return c;
  return null;
}
/** every package named by the files `start` loads, each with the file that names it first */
function packagesFrom(start: string): Map<string, string> {
  const seen = new Set<string>(), named = new Map<string, string>(), todo = [start];
  while (todo.length) {
    const f = todo.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    if (!/\.(ts|tsx)$/.test(f)) continue;
    for (const spec of loads(f)) {
      if (spec.startsWith(".")) { const to = fileOf(f, spec); if (to) todo.push(to); continue; }
      const name = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0]!;
      if (!named.has(name)) named.set(name, f.slice(kit.length + 1));
    }
  }
  return named;
}

test("the command an app runs loads no package an app may do without", () => {
  const named = packagesFrom(join(kit, "bin/kit.ts"));
  expect(named.size).toBeGreaterThan(3);                                   // it walked: the command does load packages
  expect(optional).toContain("maplibre-gl");
  const found = optional.filter((n) => named.has(n)).map((n) => `${n}, loaded at the top of ${named.get(n)}`);
  expect(found).toEqual([]);
});
test("the Markdown reader is the kit's own dependency: the compiler and the page read prose with the same one", () => {
  expect(Object.keys(pkg.dependencies ?? {})).toContain("marked");
  expect(optional).not.toContain("marked");
  expect(Object.keys(pkg.peerDependencies ?? {})).not.toContain("marked");
  // the compiler's reader does load it, which is why it cannot be optional
  expect(packagesFrom(join(kit, "bin/kit.ts")).has("marked")).toBe(true);
  // one version, written exactly, as the kit's other own dependency is
  expect(pkg.dependencies!.marked).toMatch(/^\d+\.\d+\.\d+$/);
});
test("the walk itself: an import of types alone and an import made at its moment do not count, and a top one does", () => {
  const src = (text: string) => { const out: string[] = []; for (const m of text.matchAll(/^\s*(import|export)\s+(type\s+)?([^;'"]*?\sfrom\s+)?["']([^"']+)["']/gm)) { if (!m[2]) out.push(m[4]!); } return out; };
  expect(src(`import { Marked } from "marked";\nimport type { Token } from "marked-types";\nimport "side";\nexport { a } from "./a";\nexport type { B } from "./b";\nconst x = await import("later");\n// import nope from "comment";`)).toEqual(["marked", "side", "./a"]);   // and a line that is a comment names nothing
});
