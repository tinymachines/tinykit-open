// The done-check, in headless Chrome, against a built dist/ (kit serve, under kit check) or the live site: every page
// opens with no error and the frame carries the name and the mark at phone width; the Menu lists the doors; a theme pick survives a reload with no flash; the
// share panel draws a QR code; the sensors page has its tiles; the app opens offline; Your files keeps a picked file.
// This is the starter's (the kit's scripts/new-app.sh): add a step for each thing the app does. Ends in ALL OK or a
// failure. Two things that bit: code inside page.evaluate runs in the browser, so pass values in as arguments; and a
// page that draws all the time (a WebGL game) never looks idle to Chrome, so open it with waitUntil: "load".
//   bun run scripts/check-site.ts [origin]      default http://127.0.0.1:4451
import puppeteer, { type Page } from "puppeteer-core";
import { APP } from "../src/app.config";
import { mkdtempSync as kfMkdtemp, writeFileSync as kfWrite } from "node:fs";
import { tmpdir as kfTmp } from "node:os";
import { join as kfJoin } from "node:path";

const origin = (process.argv[2] ?? "http://127.0.0.1:4451").replace(/\/$/, "");
const NAME = APP.name;
const ID = APP.prefix;
let fails = 0;
const ok = (good: boolean, what: string) => { if (!good) fails++; console.log(`${good ? "OK  " : "FAIL"} ${what}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox"] });
process.on("exit", () => { browser.process()?.kill(); });
const ctx = await browser.createBrowserContext();
const page: Page = await ctx.newPage();
const errors: string[] = [];
let offline = false;
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => {
  const u = new URL(r.url()), st = r.status();
  if (u.origin === origin && st >= 400) errors.push(`${st} from this site: ${u.pathname}`);
});
page.on("console", (m) => {
  if (m.type() !== "error" || offline || /ERR_INTERNET_DISCONNECTED/.test(m.text())) return;
  if (/Failed to load resource: the server responded with a status of \d\d\d/.test(m.text())) return;
  errors.push(m.text());
});
await page.setViewport({ width: 390, height: 844 });
const text = (sel: string) => page.evaluate((s) => document.querySelector(s)?.textContent?.trim() ?? "", sel);
const clickText = (sel: string, t: string) => page.evaluate((s, t) => { const el = [...document.querySelectorAll<HTMLElement>(s)].find((e) => e.textContent?.includes(t)); el?.click(); return !!el; }, sel, t);

// 1. every page of the table (one with a parameter in its path aside), the frame, and no Sign in
for (const p of [...APP.pages.map((x) => x.path).filter((x) => !x.includes(":")), "/nowhere"]) {
  await page.goto(`${origin}${p}`, { waitUntil: "networkidle0" });
  const h1 = await text("main h1"), brand = await text("header .brand");
  const logo = await page.evaluate(() => (document.querySelector("header .brand img") as HTMLImageElement | null)?.naturalWidth ?? 0);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  ok(h1.length > 0 && brand === NAME && logo > 0 && !wide, `${p}: "${h1}", brand "${brand}", logo ${logo}px, ${wide ? "SCROLLS SIDEWAYS" : "fits a phone"}`);
}
ok((await page.title()) === `Not here · ${NAME}`, `an unknown address says Not here (${await page.title()})`);
ok(!/sign in/i.test(await text("footer")), "the footer offers no Sign in: this kit has none");

// 2. the Menu and Home
await page.goto(`${origin}/`, { waitUntil: "networkidle0" });
await page.click("header .menu-btn"); await sleep(300);
const doors = await page.evaluate(() => [...(document.getElementById("tc-menu")?.shadowRoot?.querySelectorAll("button, a") ?? [])].map((b) => b.textContent?.trim() ?? "").filter(Boolean));
ok(doors.some((d) => d.startsWith("Here")) && doors.some((d) => d.startsWith("You")) && !doors.some((d) => /sign in/i.test(d)), `the Menu lists the doors and no Sign in: ${doors.slice(0, 3).join(" | ")}`);
await page.keyboard.press("Escape");
ok((await text("main h1")) === NAME && /src\/pages\/home\.page\.yaml/.test(await text("main")), "Home carries the app's name and the starter's rows, drawn from its page file (replace this with what Home shows)");

// 3. a theme pick survives a reload with no flash (pick the kit's Paper)
await page.goto(`${origin}/theme`, { waitUntil: "networkidle0" });
ok(await clickText(".theme-pick", "Paper"), "the theme page offers Paper");
await sleep(200);
ok(!!(await page.evaluate((k) => localStorage.getItem(k), `${APP.prefix}:theme`)), `the pick is kept under the app's prefix (${APP.prefix}:theme)`);
await page.goto(`${origin}/`, { waitUntil: "domcontentloaded" });
const early = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
ok(early === "rgb(226, 231, 235)", `reload: the page is Paper before the app runs (${early})`);

// 4. share with a QR code
await page.goto(`${origin}/theme`, { waitUntil: "networkidle0" });
// the kit's Share copies in one tap; More ways to share, beside it after, opens the panel
ok(await clickText("button", "Share this theme") && !!(await page.waitForSelector(".share-more-ways", { timeout: 10000 }).catch(() => null)), "Share this theme copies its link and offers More ways to share");
await page.click(".share-more-ways");
ok(!!(await page.waitForSelector("dialog.share-panel[open]", { timeout: 3000 }).catch(() => null)), "More ways to share opens the panel");
await sleep(500); await clickText("button", "QR code"); await sleep(300);
ok(await page.evaluate(() => [...document.querySelectorAll("svg path")].some((p) => (p.getAttribute("d")?.length ?? 0) > 2000)), "the panel draws a QR code");

// 5. sensors
await page.goto(`${origin}/sensors`, { waitUntil: "networkidle0" });
const tiles = await page.evaluate(() => document.querySelectorAll("tc-gps, tc-motion, tc-sound, tc-battery, tc-network, tc-clock").length);
ok(tiles >= 6, `the sensors page has ${tiles} tiles`);

// 6. offline
await page.goto(`${origin}/app`, { waitUntil: "networkidle0" });
await sleep(1500); await page.reload({ waitUntil: "networkidle0" }); await sleep(1000);
offline = true;
await page.setOfflineMode(true);
await page.goto(`${origin}/sensors`, { waitUntil: "domcontentloaded" }).catch(() => null);
await sleep(500);
ok((await text("main h1")) === "Sensors", `offline: /sensors opens from the cache ("${await text("main h1")}")`);
await page.setOfflineMode(false);
offline = false;

// 6b. your files, signed out: a picked file is kept on this device
const kfSample = kfJoin(kfMkdtemp(kfJoin(kfTmp(), `${ID}-check-`)), "hello.txt");
kfWrite(kfSample, `hello from ${NAME}'s check\n`);
await page.goto(`${origin}/files`, { waitUntil: "networkidle0" });
const kfInput = await page.evaluateHandle(() => document.querySelector("tc-pick")!.shadowRoot!.querySelector("input.files"));
await (kfInput as unknown as { uploadFile(p: string): Promise<void> }).uploadFile(kfSample);
let kfRows: string[] = [];
for (let i = 0; i < 40 && !kfRows.some((r) => r.startsWith("hello.txt")); i++) { await sleep(250); kfRows = await page.evaluate(() => [...document.querySelectorAll(".kfiles li")].map((li) => `${li.querySelector(".open")?.textContent} | ${li.querySelector(".state")?.textContent ?? ""}`)); }
ok(kfRows.some((r) => /^hello\.txt \| On this device/.test(r)), `your files: a picked file is kept on this device (${kfRows.join("; ")})`);

ok(errors.length === 0, errors.length ? `page errors: ${errors.join(" | ").slice(0, 400)}` : "no page errors anywhere");
await browser.close();
console.log(fails ? `check-site: ${fails} FAILED` : "check-site: ALL OK");
// exit 1 on a failure, so kit check (and a lane) cannot read ALL OK over a FAIL line (found)
process.exit(fails ? 1 : 0);
