// One address per exhibit. An exhibit is a page of the writeup tier (lib/seo.ts PageInfo `writeup`), and its page
// frames a file of its own: an app's /x/prime-atlas frames /primes/atlas/prime-atlas.html, which also answers at
// its own address and which an app serves as a copy. That file names the exhibit's page as its one real address,
// `<link rel="canonical" href="https://<site>/x/<slug>">` in its head, so a crawler or the engine that lands on the
// file, or on a copy of it elsewhere, is sent to the page.
//
// kit check and kit live hold it (app.yaml `data: strict`): each exhibit's page is opened in Chrome and every
// document a frame in it loads from the app's own host is that exhibit's file. Each such file names exactly one
// canonical address, the exhibit's page on the app's site (APP.site, also under kit check, since the address is the
// live one). A file framed by two exhibits fails: it can name only one. Every other page of its own in the build (a
// .html file that is not the app's shell: an extension, a guide) that names a canonical address must name one on the
// app's site, a page of the table or its own address; one that names none is counted in a note.

import { chromePath } from "./chrome";
import { checkHosts } from "./hosts";
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { type Declared, writeups } from "./pagedata";

/** the href of every <link rel="canonical"> in an HTML document, comments left out */
export function canonicalsOf(html: string): string[] {
  const bare = html.replace(/<!--[\s\S]*?-->/g, "");
  const out: string[] = [];
  for (const [tag] of bare.matchAll(/<link\b[^>]*>/gi)) {
    const attr = (n: string) => tag.match(new RegExp(`\\s${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i"));
    const rel = attr("rel"), href = attr("href");
    if (rel && (rel[1] ?? rel[2] ?? rel[3] ?? "").toLowerCase().split(/\s+/).includes("canonical")) out.push((href?.[1] ?? href?.[2] ?? href?.[3] ?? "").trim());
  }
  return out;
}

/** every page of its own in a build: each .html file under dist but the app's shell (dist/index.html), as an address */
export function rawPages(dist: string): string[] {
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : p.endsWith(".html") ? [p] : []; });
  return walk(dist).map((f) => `/${relative(dist, f)}`).filter((p) => p !== "/index.html").sort();
}

/** One exhibit's page as Chrome found it: the documents its frames loaded from the app's own host. */
export interface Framed { path: string; frames: string[]; why: string }

/** What is wrong, given what each exhibit's page framed and each file says. Pure, so test/ holds it. */
export function judgeCanonicals(a: {
  site: string; pages: Declared[]; framed: Framed[]; docs: Map<string, string | null>; raw: string[];
}): { ok: boolean; lines: string[] } {
  const site = a.site.replace(/\/+$/, ""), lines: string[] = [];
  const table = new Set(a.pages.map((p) => p.path).filter((p) => p.startsWith("/") && !/[:*[]/.test(p)));
  const owner = new Map<string, string[]>();
  let bad = 0, files = 0;
  for (const x of a.framed) {
    if (x.why) { bad++; lines.push(`FAIL ${x.path} (an exhibit) did not open: ${x.why}`); continue; }
    for (const f of x.frames) owner.set(f, [...(owner.get(f) ?? []), x.path]);
  }
  for (const [f, by] of owner) {
    files++;
    const want = `${site}${by[0]}`;
    if (by.length > 1) { bad++; lines.push(`FAIL ${f} is framed by ${by.length} exhibits (${by.join(", ")}): it can name only one as its address`); continue; }
    const html = a.docs.get(f);
    if (html == null) { bad++; lines.push(`FAIL ${f}, framed by ${by[0]}, could not be read`); continue; }
    const c = canonicalsOf(html);
    if (!c.length) { bad++; lines.push(`FAIL ${f}, framed by ${by[0]}, names no canonical address: give its head <link rel="canonical" href="${want}">`); }
    else if (c.length > 1) { bad++; lines.push(`FAIL ${f} names ${c.length} canonical addresses (${c.join(", ")}): one, ${want}`); }
    else if (c[0] !== want) { bad++; lines.push(`FAIL ${f}, framed by ${by[0]}, names ${c[0]} as its address, not ${want}`); }
  }
  const others = a.raw.filter((p) => !owner.has(p));
  let named = 0, none = 0;
  for (const r of others) {
    const html = a.docs.get(r);
    const c = html == null ? [] : canonicalsOf(html);
    if (!c.length) { none++; continue; }
    named++;
    const path = c[0]!.startsWith(`${site}/`) ? c[0]!.slice(site.length) : null;
    if (c.length > 1) { bad++; lines.push(`FAIL ${r} names ${c.length} canonical addresses (${c.join(", ")}): one at most`); }
    else if (path === null) { bad++; lines.push(`FAIL ${r} names ${c[0]} as its address, which is not on ${site}`); }
    else if (path !== r && !table.has(path)) { bad++; lines.push(`FAIL ${r} names ${c[0]} as its address, which is neither a page of the table nor the file itself`); }
  }
  const ex = a.framed.length, framing = new Set([...owner.values()].flat()).size;
  if (!bad && ex) lines.push(`OK   ${ex} exhibit${ex === 1 ? "" : "s"}: ${files} file${files === 1 ? "" : "s"} framed by them, each naming its exhibit's page on ${site} as its one address${ex - framing ? `; ${ex - framing} frame${ex - framing === 1 ? "s" : ""} no file of its own` : ""}`);
  if (others.length) lines.push(`note ${others.length} other page${others.length === 1 ? "" : "s"} of its own in the build: ${named} name${named === 1 ? "s" : ""} a canonical address, ${none} none`);
  return { ok: !bad, lines };
}

/** Open each exhibit's page in Chrome: the documents its frames load from the app's own host. */
export async function exhibitFrames(origin: string, pages: Declared[]): Promise<Framed[]> {
  const ex = writeups(pages).filter((p) => p.path.startsWith("/") && !/[:*[]/.test(p.path));
  if (!ex.length) return [];
  const { default: puppeteer } = await import("puppeteer-core");
  const browser = await puppeteer.launch({ executablePath: chromePath(), headless: true, args: ["--no-sandbox", "--disable-gpu", ...checkHosts()] });
  const own = new URL(origin).origin, out: Framed[] = [];
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844 });
    for (const p of ex) {
      const frames = new Set<string>();
      const on = (r: { isNavigationRequest(): boolean; frame(): unknown; url(): string }) => {
        if (!r.isNavigationRequest() || r.frame() === page.mainFrame()) return;
        const u = new URL(r.url());
        if (u.origin === own) frames.add(u.pathname);
      };
      page.on("request", on);
      const res = await page.goto(origin + p.path, { waitUntil: "networkidle2", timeout: 30000 }).catch((e: unknown) => String(e).slice(0, 100));
      await Bun.sleep(500);
      page.off("request", on);
      const why = typeof res === "string" ? res : res && res.status() >= 400 ? `answered ${res.status()}` : "";
      out.push({ path: p.path, frames: [...frames].sort(), why });
    }
  } finally { await browser.close(); }
  return out;
}

/** The whole step: each exhibit's frames found, each file read from the origin, judged. */
export async function canonicalStep(origin: string, site: string, pages: Declared[], raw: string[]): Promise<{ ok: boolean; lines: string[] }> {
  const framed = await exhibitFrames(origin, pages);
  const docs = new Map<string, string | null>();
  for (const f of new Set([...framed.flatMap((x) => x.frames), ...raw])) {
    const r = await fetch(origin + f).catch(() => null);
    docs.set(f, r?.ok ? await r.text() : null);
  }
  return judgeCanonicals({ site, pages, framed, docs, raw });
}
