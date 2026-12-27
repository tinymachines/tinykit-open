// Each page's data and its default state, in two tiers. The page table (defineApp: pages, lib/seo.ts PageInfo) says,
// for each page, what the agent page needs besides its words:
//   - a standard page: `reads`, every address on the app's own host it asks for when opened at its default state (a
//     static file or an API route, query included, "POST " before a post), and `state`, the query it opens with;
//   - an exhibit: `writeup`, the address of its Markdown writeup on the app's own host, which is its agent page.
// What every page asks for is the app's own `reads` (defineApp: reads), counted on every page and declared once. The
// table and the app's reads go out in /seo.json as they are, so the engine in kit-cdn reads the same declarations.
//
// kit check and kit live hold the declarations to the pages (app.yaml `data: strict`): each standard page is opened
// at its default state in Chrome, and what its own document (not a frame inside it) asks for of its own host by
// fetch, XHR or EventSource is recorded. A
// read not declared fails, and so does one declared and never asked for; the page must render (no Not here, no
// script error, something on it) and every read it declared must answer under 400. Each writeup must answer 200 with
// text. The kit's own frame is not the page's data, so it is never listed or counted: sign-in and the account
// (ACCOUNT_PATHS under /api), the app pad (/fleet.json, /fleet/), the manifest, the service worker and built files
// (/assets/).

import { chromePath } from "./chrome";
import { checkHosts } from "./hosts";
import { pingWord } from "../src/lib/feedrule";
export interface Declared { path: string; reads?: unknown; may?: unknown; state?: unknown; writeup?: unknown; feeds?: unknown }
/** a feed as the page table writes it: a plain path on the app's own host */
const FEED_PATH = /^\/(?!\/)[A-Za-z0-9._~-]+(\/[A-Za-z0-9._~-]+)*$/;

/** The account service's paths under /api, as the NGINX template splits them (bin/kit.ts ACCOUNT_PATHS). */
export const ACCOUNT = /^\/api\/v1\/(auth(\/|$)|me$|me\/(prefs|passkeys|sessions|files|uploads|push)(\/|$)|push\/)/;

/** a request the kit's frame makes on every app, not the page's data */
export function frameRead(path: string): boolean {
  return ACCOUNT.test(path) || path === "/fleet.json" || path.startsWith("/fleet/") || path === "/manifest.webmanifest"
    || path === "/sw.js" || path.startsWith("/assets/");
}

/** one read as the table writes it: "POST " for a post, the path, the query with its keys in order */
export function readKey(method: string, path: string, search = ""): string {
  const q = new URLSearchParams(search);
  q.sort();
  const s = q.toString();
  return `${method.toUpperCase() === "GET" ? "" : `${method.toUpperCase()} `}${path}${s ? `?${s}` : ""}`;
}

/** a declared read put the same way, so "?b=1&a=2" and "?a=2&b=1" are one */
export function normalRead(r: string): string {
  const m = r.match(/^(?:([A-Z]+) )?(\/[^?#]*)(?:\?([^#]*))?$/);
  return m ? readKey(m[1] ?? "GET", m[2]!, m[3] ?? "") : r;
}

/** A path that is a pattern and no one address: a part that starts with ":" (a parameter), or a "*" or "[" anywhere.
 * A colon anywhere made one, so a sample address with a colon inside a part (a CME's id,
 *  "2010-04-03T09:54:00-CME-001") was skipped by the data step without a word. */
const PATTERN = { test: (path: string) => /[*[]/.test(path) || path.split("/").some((part) => part.startsWith(":")) };

/** What is wrong with the declarations themselves, before any page is opened. */
export function declProblems(pages: Declared[]): string[] {
  const out: string[] = [];
  for (const p of pages) {
    const at = p.path;
    if (p.reads !== undefined) {
      if (!Array.isArray(p.reads) || !p.reads.every((r) => typeof r === "string")) { out.push(`${at}: reads is a list of addresses`); continue; }
      for (const r of p.reads as string[]) {
        if (!/^(?:[A-Z]+ )?\/(?!\/)[^#\s]*$/.test(r)) out.push(`${at}: the read "${r}" is not an address on the app's own host ("/data/x.json", "/api/v1/x?n=1", "POST /api/v1/x")`);
        else if (frameRead(r.replace(/^[A-Z]+ /, "").replace(/\?.*$/, ""))) out.push(`${at}: "${r}" is the kit's frame, not the page's data: leave it out`);
      }
      if (new Set((p.reads as string[]).map(normalRead)).size !== (p.reads as string[]).length) out.push(`${at}: a read is listed twice`);
    }
    // what the page may ask, by its data: addresses like its reads, a `*` where only the data says
    if (p.may !== undefined) {
      if (!Array.isArray(p.may) || !p.may.every((r) => typeof r === "string")) { out.push(`${at}: may is a list of addresses the page may ask for`); continue; }
      for (const r of p.may as string[]) {
        if (!/^\/(?!\/)[^#\s]*$/.test(r)) out.push(`${at}: "${r}", which the page may read, is not an address on the app's own host ("/api/v1/x/*", "/api/v1/x?sort=name")`);
        else if (frameRead(r.replace(/\?.*$/, ""))) out.push(`${at}: "${r}" is the kit's frame, not the page's data: leave it out`);
      }
    }
    // the feeds it listens on: plain paths on the app's own host
    if (p.feeds !== undefined) {
      const shaped = (r: unknown) => typeof r === "string" || (!!r && typeof r === "object" && typeof (r as Feed).path === "string" && pingWord((r as Feed).says) && Object.keys(r).every((k) => k === "path" || k === "says"));
      if (!Array.isArray(p.feeds) || !p.feeds.every(shaped)) out.push(`${at}: feeds is a list of paths the page listens on, each a path or a path with its keep-alive's word ({ path: "/api/v1/ws", says: "ping" })`);
      else for (const f of feedsOf(p.feeds).map((x) => x.path)) {
        if (!FEED_PATH.test(f) || f.split("/").some((x) => x === "." || x === "..")) out.push(`${at}: the feed "${f}" is not a plain path on the app's own host ("/api/v1/ws": no scheme, no host, no query)`);
        else if (frameRead(f)) out.push(`${at}: "${f}" is the kit's frame, not the page's data: leave it out`);
      }
    }
    if (p.state !== undefined && (typeof p.state !== "string" || !/^\?[^#\s]+$/.test(p.state))) out.push(`${at}: state is the query the page opens with ("?n=7"), not ${JSON.stringify(p.state)}`);
    if (p.writeup !== undefined) {
      if (typeof p.writeup !== "string" || !/^\/(?!\/)\S*$/.test(p.writeup)) out.push(`${at}: writeup is an address on the app's own host, not ${JSON.stringify(p.writeup)}`);
      if (p.reads !== undefined || p.state !== undefined) out.push(`${at}: a page with a writeup is an exhibit, whose agent page is the writeup: it declares no reads and no state`);
    }
  }
  return out;
}

/** Whether a read is one a page may make. In the declared address a `*` stands for one part of the path, or
 *  one value of the query, that only the page's data says; a query key written `*` may also be absent (an empty value
 *  is not sent). Everything else is the read as it is asked: the same path, no key the declaration lacks, every key
 *  it says. Only a GET may be declared so. */
export function mayRead(declared: string, seen: string): boolean {
  const cut = (r: string): [string[], URLSearchParams] | null => { const m = r.match(/^(\/[^?#]*)(?:\?([^#]*))?$/); return m ? [m[1]!.split("/"), new URLSearchParams(m[2] ?? "")] : null; };
  const d = cut(declared), s = cut(seen);
  if (!d || !s || d[0].length !== s[0].length) return false;
  if (!d[0].every((part, i) => part === s[0][i] || (part === "*" && s[0][i] !== ""))) return false;
  for (const [k, v] of s[1]) { const want = d[1].getAll(k); if (!want.length || !(want.includes("*") || want.includes(v))) return false; }
  for (const [k, v] of d[1]) if (v !== "*" && !s[1].has(k)) return false;
  return true;
}

/** The declared reads against those seen, for one page. A seen read the page may make (`may`) is not undeclared, and
 *  none of those is held to be made. */
export function judge(declared: string[], seen: Iterable<string>, may: readonly string[] = []): { undeclared: string[]; unasked: string[] } {
  const d = new Set(declared.map(normalRead)), s = new Set(seen);
  return { undeclared: [...s].filter((x) => !d.has(x) && !may.some((m) => mayRead(m, x))).sort(), unasked: [...d].filter((x) => !s.has(x)).sort() };
}

/** the pages a Chrome pass opens: standard pages at fixed addresses */
export const standard = (pages: Declared[]) => pages.filter((p) => p.path.startsWith("/") && !PATTERN.test(p.path) && p.writeup === undefined);
export const writeups = (pages: Declared[]) => pages.filter((p) => typeof p.writeup === "string");

/** One page as the pass found it. */
export interface Opened { path: string; seen: string[]; failed: string[]; rendered: boolean; why: string; words: string[];
  /** the websockets the page opened to its own host: the path, whether the line was open when the page
   *  was judged, and how many messages the page sent down it */
  sockets?: Socket[];
  /** what the kit's line says of each read that failed, or is still being made: an answer that lacks what
   *  the page file's `must:` names, or took longer than its `within:`, is a 200 to Chrome and a failure to the reader */
  unread?: string[];
  /** it showed the kit's sign-in notice: a members-only page, opened signed out */
  signin?: boolean;
  /** why the page was opened a second time: it did not open, could not start, or showed nothing after a
   *  network error, the first time; what is judged is the second opening */
  again?: string }
export interface Socket { path: string; open: boolean;
  /** what the page sent down it, each message's first 200 characters */
  sent: string[] }
/** a feed as the page table declares it: its path, and the one word the page may send down it (its keep-alive) */
export interface Feed { path: string; says?: string }
/** the feeds a page declares, from its entry in the page table: a path, or a path with its keep-alive's word */
export function feedsOf(raw: unknown): Feed[] {
  return (Array.isArray(raw) ? raw : []).flatMap((f): Feed[] => (typeof f === "string" ? [{ path: f }] : f && typeof f === "object" && typeof (f as Feed).path === "string" ? [{ path: (f as Feed).path, ...(typeof (f as Feed).says === "string" ? { says: (f as Feed).says } : {}) }] : []));
}

/** What is wrong with a page's websockets, held to the feeds it declares: a feed declared and never opened,
 *  one that did not stay open, one the page sent something down (a feed only listens), and, on a page that declares
 *  feeds, a websocket it did not declare. A websocket on a page that declares none is only said (`notes`): a page
 *  written by hand had no way to declare one before this release. */
export function judgeFeeds(feeds: readonly Feed[], sockets: readonly Socket[]): { wrong: string[]; notes: string[] } {
  const wrong: string[] = [], notes: string[] = [], declared = feeds.map((f) => f.path);
  for (const { path: f, says } of feeds) {
    const mine = sockets.filter((s) => s.path === f);
    if (!mine.length) wrong.push(`declares the feed ${f} and never opened it`);
    else if (!mine.some((s) => s.open)) wrong.push(`opened the feed ${f} and the line did not stay open (nothing answers a websocket there)`);
    // the one thing a feed may send is its keep-alive, the word the page table says
    const other = mine.flatMap((s) => s.sent).filter((m) => m !== says);
    if (other.length) wrong.push(`sent ${other.length} message${other.length === 1 ? "" : "s"} down the feed ${f} (${JSON.stringify(other[0]!.slice(0, 40))}): a feed sends nothing but ${says === undefined ? "a keep-alive it declares, and this one declares none" : `its keep-alive, ${JSON.stringify(says)}`}`);
  }
  for (const p of [...new Set(sockets.map((s) => s.path))].filter((p) => !declared.includes(p)).sort()) {
    if (declared.length) wrong.push(`opens a websocket at ${p}, not declared (its feeds in the page table)`);
    else notes.push(`opens a websocket at ${p}, which the page table does not declare (feeds: ["${p}"])`);
  }
  return { wrong, notes };
}

/** What a page shows, as the Chrome passes read it: the spark's "could not start" (, its
 *  data-k) is never the page drawn, and the boot timeline says why the app failed. Run in the page. */
export function pageLook(): { notHere: boolean; text: number; stuck: string } {
  const B = (globalThis as { __boot?: { error?: unknown; timeline?: { stage: string; failed?: boolean }[] } }).__boot;
  const shown = !!document.querySelector('[data-k="could-not-start"]');
  const failed = !!B?.timeline?.some((e) => e.stage === "handoff" && e.failed);
  const e = B?.error as { message?: string } | undefined;
  return {
    notHere: !!document.querySelector('[data-k="not-here"]'),
    text: shown ? 0 : (document.querySelector("main") ?? document.getElementById("root") ?? document.body)?.textContent?.trim().length ?? 0,
    stuck: shown || failed ? String(e?.message ?? e ?? "its app file did not load").slice(0, 160) : "",
  };
}

/** Why a page did not render, from what the pass saw (the real cause, where "nothing on it" said none). Pure,
 *  so test/ holds it. net: the page's own files (the document, its scripts and styles) that failed on the network. */
export function notRendered(res: string | { status(): number } | null, look: { notHere: boolean; text: number; stuck: string }, errors: string[], net: string[]): string {
  return typeof res === "string" ? `did not open: ${res}`
    : res && res.status() >= 400 ? `answered ${res.status()}`
    : look.notHere ? "shows Not here"
    : look.stuck ? `shows "The page could not start" (${look.stuck}${net.length ? `; ${net[0]}` : ""})`
    : errors.length ? `a script error: ${errors[0]}`
    : look.text === 0 ? (net.length ? `nothing on it after a network error: ${net[0]}` : "nothing on it") : "";
}

/** Whether a page that did not render is opened once more: it did not open, could not start, or showed
 * nothing after a network error. A browser just started drops a connection now and then. */
export const openAgain = (res: string | { status(): number } | null, look: { text: number; stuck: string }, net: string[]): boolean =>
  typeof res === "string" || !!look.stuck || (look.text === 0 && net.length > 0);

/** the page's own files that failed on the network, as "path net::ERR_..." */
export const NET_TYPES = new Set(["document", "script", "stylesheet"]);

/** Open each standard page at its default state in Chrome and record what it asks for of its own host. */
export async function openPages(origin: string, pages: Declared[], idle = 30_000): Promise<Opened[]> {
  const { default: puppeteer } = await import("puppeteer-core");
  const browser = await puppeteer.launch({ executablePath: chromePath(), headless: true, args: ["--no-sandbox", "--disable-gpu", ...checkHosts()] });
  const own = new URL(origin).origin;
  const out: Opened[] = [];
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844 });
    let seen = new Set<string>(), failed = new Set<string>(), errors: string[] = [];
    const key = (method: string, url: string) => { const u = new URL(url); return u.origin === own && !frameRead(u.pathname) ? readKey(method, u.pathname, u.search) : null; };
    const DATA = new Set(["fetch", "xhr", "eventsource"]);
    // the page's own document only: a frame inside it (an extension, an exhibit's own file) is a page of its own
    const mine = (r: { frame(): unknown }) => r.frame() === page.mainFrame();
    page.on("request", (r) => { if (!DATA.has(r.resourceType()) || !mine(r)) return; const k = key(r.method(), r.url()); if (k) seen.add(k); });
    page.on("requestfinished", (r) => { if (!DATA.has(r.resourceType()) || !mine(r)) return; const k = key(r.method(), r.url()); const st = r.response()?.status() ?? 0; if (k && st >= 400) failed.add(`${k} ${st}`); });
    page.on("requestfailed", (r) => { if (!DATA.has(r.resourceType()) || !mine(r)) return; const k = key(r.method(), r.url()); if (k) failed.add(`${k} ${r.failure()?.errorText ?? "failed"}`); });
    page.on("pageerror", (e) => errors.push(String((e as Error).message ?? e).slice(0, 120)));
    let net: string[] = [];
    page.on("requestfailed", (r) => { if (!NET_TYPES.has(r.resourceType()) || !mine(r)) return; const u = new URL(r.url()); if (u.origin === own) net.push(`${u.pathname} ${r.failure()?.errorText ?? "failed"}`); });
    // the websockets it opens to its own host: Chrome's own account of them, since a socket is no request
    let socks = new Map<string, Socket>();
    const cdp = await page.createCDPSession();
    await cdp.send("Network.enable");
    cdp.on("Network.webSocketCreated", (e: { requestId: string; url: string }) => { const u = new URL(e.url.replace(/^ws/, "http")); if (u.origin === own && !frameRead(u.pathname)) socks.set(e.requestId, { path: u.pathname, open: false, sent: [] }); });
    cdp.on("Network.webSocketHandshakeResponseReceived", (e: { requestId: string; response: { status: number } }) => { const s = socks.get(e.requestId); if (s && e.response.status === 101) s.open = true; });
    cdp.on("Network.webSocketClosed", (e: { requestId: string }) => { const s = socks.get(e.requestId); if (s) s.open = false; });
    cdp.on("Network.webSocketFrameSent", (e: { requestId: string; response?: { payloadData?: string } }) => { const s = socks.get(e.requestId); if (s && s.sent.length < 50) s.sent.push(String(e.response?.payloadData ?? "").slice(0, 200)); });
    // the copy keys the page asks for (lib/copy t()): what the words step holds the page table's `words` to
    await page.evaluateOnNewDocument(() => { (globalThis as { __kitWordsAsked?: Set<string> }).__kitWordsAsked = new Set(); });
    for (const p of standard(pages)) for (let again = ""; ;) {
      seen = new Set(); failed = new Set(); errors = []; socks = new Map(); net = [];
      const state = typeof p.state === "string" ? p.state : "";
      const opened1 = await page.goto(origin + p.path + state, { waitUntil: "load", timeout: 30000 }).catch((e: unknown) => String(e).slice(0, 100));
      // the page has opened when it asks for nothing more; one whose reads take long (three sources of 33 s each, inside
      // their own within: 60) is waited for as long as its own line says it is reading
      const reading = '.api-line[data-read="reading"], .api-line[data-read="slow"]', quiet = (ms: number) => page.waitForNetworkIdle({ concurrency: 2, idleTime: 500, timeout: ms }).then(() => "", (e: unknown) => String(e).slice(0, 100));
      let busy = typeof opened1 === "string" ? "" : await quiet(idle);
      if (busy && await page.$(reading)) { await page.waitForFunction((q: string) => !document.querySelector(q), { timeout: 125_000 }, reading).catch(() => undefined); busy = await quiet(idle); }
      const res = busy || opened1;
      await Bun.sleep(800);
      // a read may take as long as its page file lets it (within: 120 at the most): judged when it has come to something
      await page.waitForFunction(() => !document.querySelector('.api-line[data-read="reading"], .api-line[data-read="slow"]'), { timeout: 125_000 }).catch(() => undefined);
      const unread = await page.evaluate(() => [...document.querySelectorAll('.api-line[data-read="failed"], .api-line[data-read="reading"], .api-line[data-read="slow"]')].map((l) => { const said = (l.firstChild?.textContent ?? "").trim(); return said + ((l as HTMLElement).dataset.why === "address" ? " Its address has a part nobody has said yet: where the reader types it, give the source a when: ($state.q), so it waits." : /\b401\b/.test(said) ? " The server wants the reader signed in: say members on the page or the source, and the kit shows the way in (docs/app-language.md, Members only)." : ""); })).catch(() => [] as string[]);
      // a members-only page opened signed out shows the way in, and rightly asks for nothing
      const signin = await page.evaluate(() => !!document.querySelector('main [data-k="sign-in-first"]')).catch(() => false);
      const look = await page.evaluate(pageLook).catch(() => ({ notHere: false, text: 0, stuck: "" }));
      const words = await page.evaluate(() => [...((globalThis as { __kitWordsAsked?: Set<string> }).__kitWordsAsked ?? [])]).catch(() => [] as string[]);
      const why = notRendered(res, look, errors, net);
      // once more, where the first opening met the network rather than the page
      if (why && !again && openAgain(res, look, net)) { again = why; continue; }
      out.push({ path: p.path + state, seen: [...seen], failed: [...failed], rendered: !why, why, words, unread, ...(signin ? { signin } : {}), sockets: [...socks.values()].map((s) => ({ ...s, sent: [...s.sent] })), ...(again ? { again } : {}) });
      break;
    }
  } finally { await browser.close(); }
  return out;
}

/** The whole step: the declarations, each standard page opened, each writeup asked for. Lines to print, and whether
 *  it passed. */
export async function pageData(origin: string, pages: Declared[], appReads: unknown = undefined, idle?: number): Promise<{ ok: boolean; lines: string[]; opened: Opened[] }> {
  const lines: string[] = [];
  const bad = [...declProblems([{ path: "the app", reads: appReads }]).map((b) => b.replace(/^the app: /, "the app's reads (every page): ")), ...declProblems(pages)];
  const every = Array.isArray(appReads) ? (appReads as string[]).filter((r) => typeof r === "string").map(normalRead) : [];
  const askedOnce = new Set<string>();
  for (const b of bad) lines.push(`FAIL ${b}`);
  const opened = await openPages(origin, pages, idle);
  const byPath = new Map(pages.map((p) => [p.path, p]));
  let wrong = 0, reading = 0, listening = 0;
  for (const o of opened) {
    const p = byPath.get(o.path.replace(/\?.*$/, ""))!;
    const declared = Array.isArray(p.reads) ? (p.reads as string[]) : [];
    for (const x of o.seen) askedOnce.add(x);
    const { undeclared, unasked } = judge([...declared, ...every], o.seen, Array.isArray(p.may) ? (p.may as unknown[]).filter((r): r is string => typeof r === "string") : []);
    if (o.seen.some((x) => !every.includes(x))) reading++;
    for (const u of undeclared) { wrong++; lines.push(`FAIL ${o.path} reads ${u}, not declared (its reads in src/app.config.ts)`); }
    for (const u of unasked.filter((x) => !every.includes(x))) { wrong++; lines.push(`FAIL ${o.path} declares ${u} and never asked for it at its default state`); }
    for (const f of o.failed) { wrong++; lines.push(`FAIL ${o.path} at its default state: ${f}`); }
    // a read the page itself says failed, where no status above has said so already
    if (!o.failed.some((f) => / \d{3}$/.test(f))) for (const u of o.unread ?? []) { wrong++; lines.push(`FAIL ${o.path} at its default state says: ${u}`); }
    // what it may read is not held to be made, since its data decides; a page that made none of it is said
    const mays = Array.isArray(p.may) ? (p.may as unknown[]).filter((r): r is string => typeof r === "string") : [];
    if (mays.length && !o.seen.some((x) => mays.some((m) => mayRead(m, x)))) lines.push(o.signin ? `note ${o.path} is for members, and was opened signed out: it shows the way in and asked for none of what it reads` : `note ${o.path} may read ${mays.length === 1 ? mays[0] : `${mays.length} addresses`}, by its data, and asked for none of ${mays.length === 1 ? "it" : "them"}`);
    if (o.again) lines.push(`note ${o.path} was opened a second time; the first time: ${o.again}`);
    if (!o.rendered) { wrong++; lines.push(`FAIL ${o.path} does not render at its default state: ${o.why}`); }
    // its feeds: each declared one opened and still open, nothing sent down it, no other on such a page
    const fj = judgeFeeds(feedsOf(p.feeds), o.sockets ?? []);
    for (const w of fj.wrong) { wrong++; lines.push(`FAIL ${o.path} ${w}`); }
    for (const n of fj.notes) lines.push(`note ${o.path} ${n}`);
    if (Array.isArray(p.feeds) && p.feeds.length && !fj.wrong.length) listening++;
  }
  for (const u of every.filter((x) => opened.length && !askedOnce.has(x))) { wrong++; lines.push(`FAIL the app's reads (every page) name ${u}, and no page asked for it`); }
  if (!wrong) lines.push(`OK   ${opened.length} pages opened at their default state, each renders; ${reading} read data of their own${every.length ? `, every page ${every.join(", ")}` : ""}, all of it declared and answering${listening ? `; ${listening} listen${listening === 1 ? "s" : ""} on a feed, each declared, open and sent nothing but a keep-alive it declares` : ""}`);
  const ws = writeups(pages);
  let wbad = 0;
  for (const p of ws) {
    const r = await fetch(origin + (p.writeup as string)).catch(() => null);
    const body = r?.ok ? await r.text() : "";
    const type = r?.headers.get("content-type") ?? "";
    if (!r?.ok || !/^text\//.test(type) || body.trim().length < 20) { wbad++; lines.push(`FAIL ${p.path}'s writeup ${String(p.writeup)} answers ${r ? `${r.status} ${type || "no type"}, ${body.trim().length} characters` : "nothing"}, not 200 with its text`); }
  }
  if (ws.length && !wbad) lines.push(`OK   ${ws.length} exhibit${ws.length === 1 ? "" : "s"} in the writeup tier, each writeup served as text`);
  return { ok: !bad.length && !wrong && !wbad, lines, opened };
}
