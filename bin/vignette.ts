// Every page opened by a vignette link as at its own address. A vignette link, /vignette/<id> on the app's own
// domain, gets the app's shell; the kit's router asks the engine in kit-cdn which page it stands for and the page
// opens in the state it was shared in, with the address bar keeping the link's address (lib/vignette.ts). A page that
// reads location.pathname or location.search itself sees the link's address instead, and opens at its default state,
// or not at all.
//
// kit check and kit live hold it (app.yaml `data: strict`): each standard page is opened again in Chrome by a vignette
// link, the engine's answer played here (the lookup is answered in Chrome, so the engine is never asked and no click
// is counted), and must ask its own host for the same reads as at its own address and default state (bin/pagedata.ts),
// render, keep the link's address, and have asked the engine once. The first link carries a channel tag (/q).
//
// Only the lookup is held, by a Fetch pattern on a session of its own; the reads are watched as bin/pagedata.ts
// watches them. The pages share one tab, so from the second link on the app's service worker answers what it keeps
// (the shell, a built data file such as TinyKit's /data/activity.json), and under puppeteer's request interception
// Chrome reports none of those: v0.3.216 held the whole tab so, and failed TinyKit's /zoo for reading less by a
// vignette link than at its own address.
import { chromePath } from "./chrome";
import { checkHosts } from "./hosts";
import { type Declared, frameRead, NET_TYPES, notRendered, type Opened, openAgain, pageLook, readKey, standard } from "./pagedata";

/** One page as Chrome found it opened by a vignette link. */
export interface Via { path: string; link: string; seen: string[]; rendered: boolean; why: string; bar: string; asked: number;
  /** why the link was opened a second time, as bin/pagedata.ts's Opened.again */
  again?: string }

/** the vignette id the check gives the n-th page: eight letters and digits, as the engine's are */
export const checkId = (n: number) => `kc${String(n).padStart(6, "0")}`;

/** What is wrong, given each page at its own address and by a vignette link. Pure, so test/ holds it. */
export function judgeVignettes(direct: Opened[], via: Via[]): { ok: boolean; lines: string[] } {
  const lines: string[] = [];
  const by = new Map(direct.map((o) => [o.path, o]));
  let bad = 0;
  for (const v of via) {
    const d = by.get(v.path);
    const was = bad;
    if (v.again) lines.push(`note ${v.path} opened by a vignette link (${v.link}) was opened a second time; the first time: ${v.again}`);
    if (!v.rendered) { bad++; lines.push(`FAIL ${v.path} opened by a vignette link (${v.link}) does not render: ${v.why}`); }
    if (v.asked !== 1) { bad++; lines.push(`FAIL ${v.path} opened by a vignette link asked the engine ${v.asked} times, not once (each ask is a click)`); }
    if (v.bar !== v.link) { bad++; lines.push(`FAIL ${v.path} opened by a vignette link left its address for ${v.bar}: the address bar keeps the link's (navigate with the state the page opened with changes nothing)`); }
    if (d && v.rendered) {
      const a = new Set(d.seen), b = new Set(v.seen);
      const more = [...b].filter((x) => !a.has(x)).sort(), less = [...a].filter((x) => !b.has(x)).sort();
      if (more.length || less.length) {
        bad++;
        lines.push(`FAIL ${v.path} opened by a vignette link reads ${[...more.map((x) => `${x} (not at its own address)`), ...less.map((x) => `not ${x}`)].join(", ")}: `
          + "it reads the address itself; read it through the kit (usePath, useSearch, here() from lib/router)");
      }
    }
    if (was === bad && !d) { bad++; lines.push(`FAIL ${v.path} was not opened at its own address to compare`); }
  }
  if (!bad && via.length) lines.push(`OK   ${via.length} page${via.length === 1 ? "" : "s"} opened by a vignette link as at ${via.length === 1 ? "its" : "their"} own address and state, each asking the engine once and keeping the link's address`);
  return { ok: !bad, lines };
}

/** Open each standard page by a vignette link, the engine's lookup answered here. */
export async function openByVignette(origin: string, pages: Declared[]): Promise<Via[]> {
  const list = standard(pages);
  if (!list.length) return [];
  const { default: puppeteer } = await import("puppeteer-core");
  const browser = await puppeteer.launch({ executablePath: chromePath(), headless: true, args: ["--no-sandbox", "--disable-gpu", ...checkHosts()] });
  const own = new URL(origin).origin, out: Via[] = [];
  const answers = new Map(list.map((p, i) => [checkId(i), { path: p.path, query: typeof p.state === "string" ? p.state.slice(1) : "", lang: "en" }]));
  // the engine's lookup, wherever the app's engine is (kit-cdn, or kit serve's stand-in under /__short)
  const LOOKUP = /\/api\/v1\/vignettes\/([a-z0-9]{6,16})$/;
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844 });
    let seen = new Set<string>(), asked = 0, errors: string[] = [];
    const DATA = new Set(["fetch", "xhr", "eventsource"]);
    const engine = await page.createCDPSession();
    engine.on("Fetch.requestPaused", (e: { requestId: string; request: { url: string; method: string } }) => {
      const m = new URL(e.request.url).pathname.match(LOOKUP);
      if (!m || e.request.method !== "GET") { void engine.send("Fetch.continueRequest", { requestId: e.requestId }).catch(() => {}); return; }
      asked++;
      const a = answers.get(m[1]!);
      const headers = [{ name: "content-type", value: "application/json" }, { name: "access-control-allow-origin", value: own }, { name: "cache-control", value: "no-store" }];
      void engine.send("Fetch.fulfillRequest", { requestId: e.requestId, responseCode: a ? 200 : 404, responseHeaders: headers, body: Buffer.from(a ? JSON.stringify(a) : "{}").toString("base64") }).catch(() => {});
    });
    await engine.send("Fetch.enable", { patterns: [{ urlPattern: "*/api/v1/vignettes/*", requestStage: "Request" }] });
    page.on("request", (r) => {
      const u = new URL(r.url());
      if (LOOKUP.test(u.pathname)) return;
      if (DATA.has(r.resourceType()) && r.frame() === page.mainFrame() && u.origin === own && !frameRead(u.pathname)) seen.add(readKey(r.method(), u.pathname, u.search));
    });
    page.on("pageerror", (e) => errors.push(String((e as Error).message ?? e).slice(0, 120)));
    let net: string[] = [];
    page.on("requestfailed", (r) => { if (!NET_TYPES.has(r.resourceType()) || r.frame() !== page.mainFrame()) return; const u = new URL(r.url()); if (u.origin === own) net.push(`${u.pathname} ${r.failure()?.errorText ?? "failed"}`); });
    let n = 0;
    for (const p of list) {
      const id = checkId(n), link = `/vignette/${id}${n === 0 ? "/q" : ""}`;
      n++;
      // opened once more where the first opening met the network rather than the page; the engine's answer is played here,
      // so a second opening is no second click
      for (let again = ""; ;) {
        seen = new Set(); asked = 0; errors = []; net = [];
        const res = await page.goto(origin + link, { waitUntil: "networkidle2", timeout: 30000 }).catch((e: unknown) => String(e).slice(0, 100));
        await Bun.sleep(800);
        const look = await page.evaluate(pageLook).catch(() => ({ notHere: false, text: 0, stuck: "" }));
        const at = await page.evaluate(() => ({
          k: document.querySelector("[data-k^='vignette-']")?.getAttribute("data-k") ?? "",
          bar: location.pathname + location.search,
        })).catch(() => ({ k: "", bar: "" }));
        const base = notRendered(res, look, errors, net).replace(/^shows Not here$/, "shows not-here");
        const why = typeof res === "string" || (res && res.status() >= 400) || !at.k ? base : `shows ${at.k}`;
        if (why && !again && !at.k && openAgain(res, look, net)) { again = why; continue; }
        out.push({ path: p.path + (typeof p.state === "string" ? p.state : ""), link, seen: [...seen], rendered: !why, why, bar: at.bar, asked, ...(again ? { again } : {}) });
        break;
      }
    }
  } finally { await browser.close(); }
  return out;
}

/** The whole step: each page by a vignette link, against the same pages at their own addresses. */
export async function vignetteStep(origin: string, pages: Declared[], direct: Opened[]): Promise<{ ok: boolean; lines: string[] }> {
  return judgeVignettes(direct, await openByVignette(origin, pages));
}
