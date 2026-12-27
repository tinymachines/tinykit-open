// The light gate. A commit that differs from the app's last full check (out/check-ok) only in the kit's pin, the
// package.json and pyproject.toml that name the kit and their bun.lock and uv.lock, may be deployed on a light check:
// typecheck, build, and each of the app's open pages loaded in headless Chrome with no error in its console and no
// asset that failed to load. `kit check --light` records a pass in out/check-light as "<commit> <the full check's
// commit>", the way kit check records out/check-ok; kit deploy takes either. Anything else needs the full check.
import { chromePath } from "./chrome";
import { $ } from "bun";
import { existsSync, readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { checkHosts } from "./hosts";

const KIT = "tinymachines/tinykit-open.git";

/** The files a kit pin writes, relative to the top of the repo: every tracked package.json and pyproject.toml that
 *  names the kit, and the lock beside each (as kit pin finds them). */
export function pinFiles(tracked: string[], read: (f: string) => string): string[] {
  const named = tracked.filter((f) => /(^|\/)(package\.json|pyproject\.toml)$/.test(f) && read(f).includes(KIT));
  const lockOf = (f: string) => f.replace(/[^/]+$/, "") + (f.endsWith("package.json") ? "bun.lock" : "uv.lock");
  return [...named, ...named.map(lockOf).filter((l) => tracked.includes(l))];
}

/** The folders outside the app's own that its code names: every relative import, require, url() or @import
 *  in the app's sources that climbs out of its folder (any string that starts with ../, read widely), as the folder it lands in, from the top of the repo with a
 *  trailing slash. app is the app's folder from the top ("app/", or "" for an app at the top, which has no outside);
 * files are the app's sources, their paths from the top. An app's beta reads ./././components/kit. */
export function readsOutside(app: string, files: { path: string; text: string }[]): string[] {
  if (!app) return [];
  const out = new Set<string>();
  // any string that starts by climbing (an import, a require, a path built with join or resolve) and any url() that does:
  // read too widely, a path only sends the app to the full check
  const spec = /(?:["'`]|\burl\(\s*)((?:\.\.\/)+[^"'`)\s;]*)/g;
  // a bare ".." is a path being built (join(dir, "..", "..")), whose climb this cannot count: it counts every path
  for (const f of files) if (/["'`]\.\.["'`]/.test(f.text)) out.add("");
  for (const f of files) for (const m of f.text.matchAll(spec)) {
    const to = posix.normalize(posix.join(posix.dirname(f.path), m[1]!));
    if (to.startsWith("../")) continue;   // out of the repo: no commit of it says anything
    // the top of the repo itself counts every path
    if (!to.startsWith(app)) out.add(to === "." ? "" : posix.dirname(to) === "." ? to : posix.dirname(to) + "/");
  }
  return [...out].sort();
}

/** Why a commit may not stand on a light check, or null when it may: changed holds the paths that differ between the
 *  full check's commit and this one; pins the pin files. A commit equal to the checked one needs no light check.
 * app: the app's folder from the top of the repo ("app/"), when the repo holds more
 *  than the app. A path outside it says nothing of the app and is not counted, unless it is in reads, the folders the
 *  app's own code takes from outside (readsOutside). Not given, or "", every path counts, as before. */
export function lightWhyNot(o: { checked: string; head: string; ancestor: boolean; changed: string[]; pins: string[]; app?: string; reads?: string[] }): string | null {
  if (!o.checked) return "out/check-ok names no commit: there is no full check to stand on";
  if (o.checked === o.head) return "HEAD is the commit the full check passed: it needs no light check";
  if (!o.ancestor) return `the full check's commit ${o.checked} is not under HEAD`;
  if (!o.changed.length) return `HEAD changes nothing past ${o.checked}`;
  const counts = (f: string) => !o.app || f.startsWith(o.app) || o.pins.includes(f) || (o.reads ?? []).some((r) => f.startsWith(r));
  const other = o.changed.filter(counts).filter((f) => !o.pins.includes(f));
  if (other.length) return `HEAD changes more than the kit's pin past ${o.checked}: ${other.slice(0, 5).join(", ")}${other.length > 5 ? ", ..." : ""}`;
  return null;
}

/** The same, read from the repo this runs in: the full check's commit (out/check-ok beside package.json) and HEAD. */
export async function lightHere(): Promise<{ why: string | null; checked: string; head: string }> {
  const top = (await $`git rev-parse --show-toplevel`.quiet().text()).trim();
  const head = (await $`git rev-parse --short HEAD`.quiet().text()).trim();
  const checked = existsSync("out/check-ok") ? readFileSync("out/check-ok", "utf8").trim() : "";
  if (!checked) return { why: lightWhyNot({ checked, head, ancestor: false, changed: [], pins: [] }), checked, head };
  const ancestor = (await $`git -C ${top} merge-base --is-ancestor ${checked} HEAD`.quiet().nothrow()).exitCode === 0;
  const changed = ancestor ? (await $`git -C ${top} diff --name-only ${checked} HEAD`.quiet().text()).split("\n").filter(Boolean) : [];
  const tracked = (await $`git -C ${top} ls-files`.quiet().text()).split("\n").filter(Boolean);
  const pins = pinFiles(tracked, (f) => readFileSync(join(top, f), "utf8"));
  const { app, reads } = appScope(top, (await $`git rev-parse --show-prefix`.quiet().text()).trim(), tracked);
  return { why: lightWhyNot({ checked, head, ancestor, changed, pins, app, reads }), checked, head };
}

/** The app's folder from the top of the repo and the folders outside it that its code reads (readsOutside), from the
 *  tracked files: its sources are the .ts, .tsx, .js, .mjs, .cjs, .jsx, .css, .html and tsconfig files under its folder. */
export function appScope(top: string, app: string, tracked: string[]): { app: string; reads: string[] } {
  const src = tracked.filter((f) => f.startsWith(app) && /(\.(tsx?|jsx?|mjs|cjs|css|html)|(^|\/)tsconfig[^/]*\.json)$/.test(f) && !/(^|\/)(node_modules|dist|out)\//.test(f));
  const files = app ? src.flatMap((f) => { try { return [{ path: f, text: readFileSync(join(top, f), "utf8") }]; } catch { return []; } }) : [];
  return { app, reads: readsOutside(app, files) };
}

/** What kit deploy accepts: a full check on HEAD, or a light one whose full check still stands under it. */
export async function deployGate(): Promise<{ ok: boolean; line: string }> {
  const head = (await $`git rev-parse --short HEAD`.quiet().text()).trim();
  const full = existsSync("out/check-ok") ? readFileSync("out/check-ok", "utf8").trim() : "nothing";
  if (full === head) return { ok: true, line: `kit check ended ALL OK on ${head}` };
  const [lightAt = "", on = ""] = existsSync("out/check-light") ? readFileSync("out/check-light", "utf8").trim().split(/\s+/) : [];
  if (lightAt !== head) return { ok: false, line: `refusing: kit check has not ended ALL OK on ${head} (out/check-ok says ${full}${lightAt ? `, out/check-light ${lightAt}` : ""})` };
  const here = await lightHere();
  if (here.why || on !== here.checked) return { ok: false, line: `refusing: the light check on ${head} does not stand: ${here.why ?? `it was on ${on}, and the full check is now ${here.checked}`}` };
  return { ok: true, line: `kit check --light ended LIGHT OK on ${head}, the kit's pin past the full check on ${on}` };
}

/** The commit whose recordings stand for HEAD: what the full check wrote for its commit (out/words.json,
 *  the words each page showed, which kit deploy publishes as /words.json, names in seo.json, and reads for the kit's
 *  words in /copy/<lang>.json). HEAD itself; or, where HEAD stands on a light check, the full check's commit under it,
 *  since nothing but the kit's pin lies between them. On v0.3.294 a light deploy published none of it. */
export async function recordedCommit(head: string): Promise<{ commit: string; light: boolean }> {
  const [lightAt = "", on = ""] = existsSync("out/check-light") ? readFileSync("out/check-light", "utf8").trim().split(/\s+/) : [];
  if (lightAt !== head || !on) return { commit: head, light: false };
  const here = await lightHere();
  return !here.why && here.checked === on && here.head === head ? { commit: on, light: true } : { commit: head, light: false };
}

/** Whether a console line is the check's own doing: a check's browser reaches no host but this machine
 * (bin/hosts.ts), so a page's socket or read to another host fails with
 *  ERR_NAME_NOT_RESOLVED. The full check stands those hosts in; the light check does not, and says which it met.
 *  Only inside a check (KIT_NO_HOSTS=1, which kit check sets before --light runs). */
export function blockedByCheck(text: string, own: string, inCheck = process.env.KIT_NO_HOSTS === "1"): boolean {
  // against a live site (kit live, a roll's look at what a visitor gets) a name that does not resolve is a real fault
  if (!inCheck || !/net::ERR_NAME_NOT_RESOLVED/.test(text)) return false;
  const at = text.match(/\b(?:wss?|https?):\/\/([^/'"\s:]+)/);
  return !!at && at[1] !== own.replace(/:\d+$/, "");
}

/** Each page loaded in headless Chrome at a phone's width: every error in its console (a page's own error included),
 *  and every asset of the site's own (a script, a style sheet, a picture, a font, the manifest, the page itself) that
 *  failed or answered 400 or more. A read of the API that fails is the page's to say, and is not counted; Chrome's
 *  own "Failed to load resource" line for it is not either, since the asset list holds what it means. */
export async function lightLoads(origin: string, paths: string[]): Promise<{ ok: boolean; lines: string[] }> {
  const { default: puppeteer } = await import("puppeteer-core");
  const browser = await puppeteer.launch({ executablePath: chromePath(), headless: true, args: ["--no-sandbox", "--disable-gpu", ...checkHosts()] });
  const own = new URL(origin).host, ASSET = new Set(["document", "script", "stylesheet", "image", "font", "manifest"]);
  const lines: string[] = [], held = new Set<string>();
  let bad = 0;
  try {
    for (const p of paths) {
      const page = await browser.newPage();
      await page.setViewport({ width: 390, height: 844 });
      const said: string[] = [], failed: string[] = [];
      page.on("console", (m) => {
        if (m.type() !== "error" || /^Failed to load resource/.test(m.text())) return;
        if (blockedByCheck(m.text(), own)) { held.add(m.text().match(/\b(?:wss?|https?):\/\/([^/'"\s:]+)/)?.[1] ?? "?"); return; }
        said.push(m.text().slice(0, 160));
      });
      page.on("pageerror", (e) => said.push(`thrown: ${String((e as Error).message ?? e).slice(0, 160)}`));
      page.on("requestfailed", (r) => { const u = new URL(r.url()); if (u.host === own && ASSET.has(r.resourceType())) failed.push(`${r.resourceType()} ${u.pathname} (${r.failure()?.errorText ?? "failed"})`); });
      page.on("response", (r) => { const u = new URL(r.url()); if (u.host === own && r.status() >= 400 && ASSET.has(r.request().resourceType())) failed.push(`${r.request().resourceType()} ${u.pathname} ${r.status()}`); });
      try {
        await page.goto(origin + p, { waitUntil: "networkidle2", timeout: 30_000 });
        await new Promise((r) => setTimeout(r, 500));
      } catch (e) { said.push(`did not load: ${String((e as Error).message ?? e).slice(0, 120)}`); }
      await page.close();
      if (said.length || failed.length) { bad++; lines.push(`FAIL ${p}: ${[...said.map((s) => `console: ${s}`), ...failed.map((f) => `asset: ${f}`)].slice(0, 4).join(" | ")}`); }
    }
  } finally { await browser.close(); }
  if (held.size) lines.push(`note the pages reach ${[...held].sort().join(", ")}, which a check's browser cannot (the full check stands them in): not counted`);
  lines.push(bad ? `FAIL ${bad} of ${paths.length} pages` : `OK   ${paths.length} page${paths.length === 1 ? "" : "s"} loaded: no console error, no asset failed`);
  return { ok: bad === 0, lines };
}
