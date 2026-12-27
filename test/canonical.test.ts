// One address per exhibit (bin/canonical.ts, the sharing engine's chunk 7): an exhibit's file names the exhibit's
// page as its one canonical address.
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { canonicalsOf, judgeCanonicals, rawPages } from "../bin/canonical";

const SITE = "https://maths.example";
const head = (...links: string[]) => `<!doctype html><html><head><title>x</title>${links.join("")}</head><body>x</body></html>`;
const canon = (href: string) => `<link rel="canonical" href="${href}">`;
const pages = [{ path: "/" }, { path: "/x/atlas", writeup: "/api/v1/exhibits/atlas/writeup.md" }, { path: "/x/orchestra", writeup: "/api/v1/exhibits/orchestra/writeup.md" }, { path: "/about" }];

test("canonical links are read whatever the order, quotes or case of their attributes; comments and other links are not", () => {
  expect(canonicalsOf(head(canon(`${SITE}/x/atlas`)))).toEqual([`${SITE}/x/atlas`]);
  expect(canonicalsOf(`<LINK href='${SITE}/a' REL="Canonical"><link rel=canonical href=${SITE}/b>`)).toEqual([`${SITE}/a`, `${SITE}/b`]);
  expect(canonicalsOf(`<!-- ${canon(`${SITE}/old`)} --><link rel="stylesheet" href="/s.css"><link rel="alternate canonical" href="${SITE}/c">`)).toEqual([`${SITE}/c`]);
  expect(canonicalsOf(head())).toEqual([]);
});

test("the build's own pages: every .html file but the app's shell", () => {
  const d = mkdtempSync(join(tmpdir(), "kit-canon-"));
  for (const f of ["index.html", "primes/atlas/prime-atlas.html", "extensions/bench/index.html", "assets/a.js"]) { mkdirSync(join(d, f, ".."), { recursive: true }); writeFileSync(join(d, f), "x"); }
  expect(rawPages(d)).toEqual(["/extensions/bench/index.html", "/primes/atlas/prime-atlas.html"]);
});

const judge = (framed: { path: string; frames: string[]; why?: string }[], docs: Record<string, string | null>, raw: string[] = []) =>
  judgeCanonicals({ site: `${SITE}/`, pages, framed: framed.map((f) => ({ why: "", ...f })), docs: new Map(Object.entries(docs)), raw });

test("each exhibit's file names its exhibit's page on the site, once: passes, and says so", () => {
  const r = judge([{ path: "/x/atlas", frames: ["/primes/atlas.html"] }, { path: "/x/orchestra", frames: ["/primes/orchestra.html"] }],
    { "/primes/atlas.html": head(canon(`${SITE}/x/atlas`)), "/primes/orchestra.html": head(canon(`${SITE}/x/orchestra`)) }, ["/primes/atlas.html", "/primes/orchestra.html"]);
  expect(r).toEqual({ ok: true, lines: [`OK   2 exhibits: 2 files framed by them, each naming its exhibit's page on ${SITE} as its one address`] });
});

test("an exhibit's file with no canonical, two, the wrong page, or the file's own address fails, each named", () => {
  const r = judge([{ path: "/x/atlas", frames: ["/a.html", "/b.html", "/c.html", "/d.html"] }], {
    "/a.html": head(), "/b.html": head(canon(`${SITE}/x/atlas`), canon(`${SITE}/x/atlas`)), "/c.html": head(canon(`${SITE}/x/orchestra`)), "/d.html": head(canon(`${SITE}/d.html`)),
  });
  expect(r.ok).toBe(false);
  expect(r.lines).toEqual([
    `FAIL /a.html, framed by /x/atlas, names no canonical address: give its head <link rel="canonical" href="${SITE}/x/atlas">`,
    `FAIL /b.html names 2 canonical addresses (${SITE}/x/atlas, ${SITE}/x/atlas): one, ${SITE}/x/atlas`,
    `FAIL /c.html, framed by /x/atlas, names ${SITE}/x/orchestra as its address, not ${SITE}/x/atlas`,
    `FAIL /d.html, framed by /x/atlas, names ${SITE}/d.html as its address, not ${SITE}/x/atlas`,
  ]);
});

test("another host's address fails too: the copy elsewhere names this site, never the other way round", () => {
  const r = judge([{ path: "/x/atlas", frames: ["/a.html"] }], { "/a.html": head(canon("https://first.example.com/prime-atlas.html")) });
  expect(r.lines).toEqual([`FAIL /a.html, framed by /x/atlas, names https://first.example.com/prime-atlas.html as its address, not ${SITE}/x/atlas`]);
});

test("a file two exhibits frame fails, since it can name only one; an exhibit that did not open fails", () => {
  const r = judge([{ path: "/x/atlas", frames: ["/shared.html"] }, { path: "/x/orchestra", frames: ["/shared.html"] }, { path: "/x/gone", frames: [], why: "answered 404" }], { "/shared.html": head(canon(`${SITE}/x/atlas`)) });
  expect(r.lines).toEqual(["FAIL /x/gone (an exhibit) did not open: answered 404", "FAIL /shared.html is framed by 2 exhibits (/x/atlas, /x/orchestra): it can name only one as its address"]);
});

test("the build's other pages: a canonical is held to the site and the table or the file itself; none is a note", () => {
  const ok = judge([], { "/ext/a.html": head(canon(`${SITE}/about`)), "/ext/b.html": head(canon(`${SITE}/ext/b.html`)), "/ext/c.html": head() }, ["/ext/a.html", "/ext/b.html", "/ext/c.html"]);
  expect(ok).toEqual({ ok: true, lines: ["note 3 other pages of its own in the build: 2 name a canonical address, 1 none"] });
  const bad = judge([], { "/ext/a.html": head(canon(`${SITE}/nowhere`)), "/ext/b.html": head(canon("https://elsewhere.example/b")) }, ["/ext/a.html", "/ext/b.html"]);
  expect(bad.lines).toEqual([
    `FAIL /ext/a.html names ${SITE}/nowhere as its address, which is neither a page of the table nor the file itself`,
    `FAIL /ext/b.html names https://elsewhere.example/b as its address, which is not on ${SITE}`,
    "note 2 other pages of its own in the build: 2 name a canonical address, 0 none",
  ]);
});

test("an exhibit framing nothing of its own passes, and is counted", () => {
  const r = judge([{ path: "/x/atlas", frames: ["/a.html"] }, { path: "/x/orchestra", frames: [] }], { "/a.html": head(canon(`${SITE}/x/atlas`)) });
  expect(r.lines).toEqual([`OK   2 exhibits: 1 file framed by them, each naming its exhibit's page on ${SITE} as its one address; 1 frames no file of its own`]);
});
