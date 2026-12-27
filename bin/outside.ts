// What a site loads from hosts we do not run. kit check and kit live open each page the
// app's config lists (pages[].path) in Chrome and record every request whose host is not the site's own. Allowed: the
// kit's CDN (cdn.example.com), and the hosts the app names in app.yaml's `origins:` (its own data services on our
// machines). Anything else is a FAIL, with the page, the kind and the address. The same pass fails a :hover rule in
// any of the pages' style sheets that is not under @media (hover: hover), and a button under 44 by 44 px at a phone's
// width.
import { chromePath } from "./chrome";
import { CDN_HOST } from "./cdnstandin";
import { checkHosts } from "./hosts";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { KIT_LINK_PARTS, LINK_MIN, LINK_MIN_WIDE, OWN_LINKS_FAIL_FROM, linkTargets, ownLinksFail, type LinkTargets } from "./linktargets";

/** this kit's version, which decides whether an app's own short links fail yet (bin/linktargets.ts) */
const KIT_VERSION = (() => { try { return String((JSON.parse(readFileSync(join(import.meta.dir, "../package.json"), "utf8")) as { version?: string }).version ?? "0.0.0"); } catch { return "0.0.0"; } })();
import { existsSync, readFileSync } from "node:fs";

/** the kit's CDN, where this copy of the kit has one (src/services.js) */
export const ALWAYS: string[] = CDN_HOST ? [CDN_HOST] : [];

/** A page is measured once what it is drawn with is in: every style sheet it links has loaded (or failed) and
 *  its fonts are ready. networkidle2 lets two requests run on, and a style sheet slow to come was one of them: under
 * load some apps' buttons were measured unstyled (the header's Menu 16 by 6 px) and kit live failed them. Run
 *  in the page (page.evaluate), so it uses nothing from here; each wait gives up after cap ms. */
export async function drawnWith(cap: number): Promise<{ sheets: number; fonts: string }> {
  const until = (p: Promise<unknown>) => Promise.race([p, new Promise((r) => setTimeout(r, cap))]);
  if (document.readyState === "loading") await until(new Promise((r) => document.addEventListener("DOMContentLoaded", r, { once: true })));
  const late = [...document.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"]')].filter((l) => !l.sheet && !l.disabled && l.media !== "print");
  await until(Promise.all(late.map((l) => new Promise((r) => { l.addEventListener("load", r, { once: true }); l.addEventListener("error", r, { once: true }); }))));
  await until(document.fonts.ready);
  await until(new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return { sheets: late.length, fonts: document.fonts.status };
}
/** how long drawnWith waits for each thing, in ms */
export const SETTLE_CAP = 10_000;

/** The hosts app.yaml allows besides the site's own and the CDN. */
export function declaredOrigins(): string[] {
  if (!existsSync("app.yaml")) return [];
  const m = Bun.YAML.parse(readFileSync("app.yaml", "utf8")) as { origins?: unknown } | null;
  const o = m && Array.isArray(m.origins) ? m.origins : [];
  return o.filter((x): x is string => typeof x === "string").map((x) => x.replace(/^https?:\/\//, "").replace(/\/.*$/, "").toLowerCase());
}

/** policy (step 3): the Content-Security-Policy the page should send (bin/csp.ts), report
 *  only. The first page must send exactly it, and nothing a page does may break it: the browser's own
 *  securitypolicyviolation events are read on every page, so this also catches what the request list cannot (a
 *  frame, a worker's address, eval).
 * local: this run's own services, as host:port (kit check's account service and its boot gateway):
 *  a page may reach them as it reaches its own host. Never said for a live site.
 *  ownFail: whether a short link in the app's own markup fails the step (default: by this kit's version, from
 *  OWN_LINKS_FAIL_FROM on); a test says it either way. */
export async function outsideLoads(origin: string, paths: string[], allowed: string[], policy?: string, local: string[] = [], ownFail: boolean = ownLinksFail(KIT_VERSION)): Promise<{ ok: boolean; lines: string[] }> {
  const { default: puppeteer } = await import("puppeteer-core");
  const browser = await puppeteer.launch({ executablePath: chromePath(), headless: true, args: ["--no-sandbox", "--disable-gpu", ...checkHosts()] });
  const own = new URL(origin).host;
  const seen = new Map<string, Set<string>>();   // host -> "page kind path"
  const used = new Set<string>();
  const loose = new Set<string>();   // style rules with :hover outside (hover: hover)
  const tiny = new Set<string>();    // buttons under 44 by 44
  const ringless = new Set<string>(); // buttons with no focus ring, or one that is cut off
  // the link rule (bin/linktargets.ts): what fails (the kit's own parts), what is noted (the app's own markup, and
  // what is not settled), and the pages it could not be measured on, which fail too
  const links = { alone: 0, inText: 0, measured: 0, kit: new Set<string>(), own: new Set<string>(), threw: [] as string[] };
  const takeLinks = (lk: LinkTargets, p: string, phone: boolean) => {
    if (phone) { links.alone += lk.alone; links.inText += lk.inText; links.measured += lk.measured; }
    const at = phone ? "" : " at 1280 px";
    for (const x of lk.small) { if (x.kit) links.kit.add(`${p} ${x.name} a press lands over ${x.h} px${x.box !== x.h ? ` of its ${x.box} px box` : ""}${at}`); else if (phone) links.own.add(`${p} ${x.name} ${x.w}x${x.h}`); }
    for (const x of lk.stray) { if (x.kit) links.kit.add(`${p} ${x.name} ${x.n} of ${x.of} presses in its box land on "${x.on}"${at}`); else if (phone) links.own.add(`${p} ${x.name} presses in its box land on "${x.on}"`); }
    for (const x of lk.out) if (x.kit) links.kit.add(`${p} ${x.name} reaches ${x.by} px out of its row${at}`);
    for (const x of lk.wraps) links.kit.add(`${p} ${x.name} scrolls ${x.by} px down${at}`);
    for (const x of lk.narrow) { if (x.kit) links.kit.add(`${p} ${x.name} ${x.w} px wide, under ${LINK_MIN_WIDE}${at}`); else if (phone) links.own.add(`${p} ${x.name} ${x.w} px wide, under ${LINK_MIN_WIDE}`); }
  };
  let zoom = 1;
  const broke = new Map<string, Set<string>>();   // "directive blocked" -> pages
  let sent: string | null | undefined;            // the policy header on the first page
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844 });
    let at = "/";
    await page.exposeFunction("__kitCsp", (what: string) => { const s = broke.get(what) ?? new Set<string>(); s.add(at); broke.set(what, s); });
    await page.evaluateOnNewDocument(() => {
      document.addEventListener("securitypolicyviolation", (e) => {
        const b = e.blockedURI || "inline";
        if (/^(chrome|moz|safari)-extension/.test(b)) return;
        let where = b; try { where = new URL(b).host || b; } catch { /* inline, eval, data, blob */ }
        (window as unknown as { __kitCsp: (s: string) => void }).__kitCsp(`${e.effectiveDirective} ${where}`);
      });
    });
    page.on("request", (r) => {
      let u: URL;
      try { u = new URL(r.url()); } catch { return; }
      if (!/^(https?|wss?):$/.test(u.protocol) || u.host === own || local.includes(u.host)) return;
      if (allowed.includes(u.hostname)) { used.add(u.hostname); return; }
      const s = seen.get(u.hostname) ?? new Set<string>();
      if (s.size < 4) s.add(`${at} ${r.resourceType()} ${u.pathname.slice(0, 70)}`);
      seen.set(u.hostname, s);
    });
    for (const p of paths) {
      at = p;
      const res = await page.goto(origin + p, { waitUntil: "networkidle2", timeout: 30000 }).catch(() => null);
      if (sent === undefined && res) sent = res.headers()["content-security-policy-report-only"] ?? res.headers()["content-security-policy"] ?? null;
      await page.evaluate(drawnWith, SETTLE_CAP).catch(() => null);
      await Bun.sleep(800);
      // Every :hover in the page's style sheets sits under @media (hover: hover) (or (hover: none), which only undoes one);
      // a touch screen keeps :hover on the last thing tapped. Not counted: the drag target (hovered only mid-drag) and a
      // library's own sheet we bundle and do not write (maplibre-gl)
      const found = await page.evaluate(() => {
        const out: string[] = [];
        const walk = (rules: CSSRuleList, guarded: boolean, from: string) => { for (const r of [...rules]) {
          if (r instanceof CSSMediaRule) walk(r.cssRules, guarded || /hover:\s*(hover|none)/.test(r.conditionText), from);
          else if (r instanceof CSSStyleRule) {
            if (/:hover/.test(r.selectorText) && !guarded && !/\.pane\.target:hover/.test(r.selectorText) && !/^\.maplibregl-/.test(r.selectorText)) out.push(`${from}: ${r.selectorText.slice(0, 90)}`);
            if (r.cssRules?.length) walk(r.cssRules, guarded, from);
          } else if ("cssRules" in r && (r as CSSGroupingRule).cssRules) walk((r as CSSGroupingRule).cssRules, guarded, from);
        } };
        for (const sh of [...document.styleSheets]) { try { walk(sh.cssRules, false, (sh.href ?? "inline").replace(location.origin, "")); } catch { /* another origin's sheet */ } }
        return out;
      }).catch(() => [] as string[]);
      for (const f of found) loose.add(f);
      // Every button on the page is 44 by 44 px or more at a phone's width, the kit's promise. Not counted: what reads as a
      // link in a line (.linkish, a source chip, a file's name), tc-param's tray in its tile, a library's own controls
      // (maplibre's zoom) and keys in a [data-dense] block (a keyboard of ten across a phone)
      const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('button, a.btn, [role="button"], input[type="button"], input[type="submit"]')]
        .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden" && !e.closest('[hidden], dialog:not([open]), .linkish, .src-chip, .kfiles, .tc-param, [aria-hidden="true"], [data-dense], .maplibregl-ctrl'))
        // measured in the page's own CSS px: an app that sets html { zoom } is held to 44 before its zoom, and the zoom is
        // said on the result line
        .map((e) => { const z = Number(getComputedStyle(document.documentElement).zoom) || 1, r = e.getBoundingClientRect(); return { w: r.width / z, h: r.height / z, e }; })
        .filter(({ w, h }) => h < 43.5 || w < 43.5)
        // a button in a drawing is an SVG element, whose className is no string: its class is read as an attribute
        .map(({ w, h, e }) => `${(e.getAttribute("class") || e.tagName).trim().split(/\s+/).slice(0, 3).join(".")} "${(e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 18)}" ${Math.round(w)}x${Math.round(h)}`)).catch(() => [] as string[]);
      for (const f of small) tiny.add(`${p} ${f}`);
      // The link rule (bin/linktargets.ts). A link alone on its line is a target of 44 px or more; one with words beside it
      // on its line is in running text and is not held. Short in one of the kit's own parts fails; in the app's own markup
      // it is a note for now, saying what the app does about it. Measured by where a press lands. A measurement that throws
      // fails the step (it was caught, and the step then said OK with no links counted).
      try { takeLinks(await page.evaluate(linkTargets, KIT_LINK_PARTS, LINK_MIN, LINK_MIN_WIDE), p, true); }
      catch (e) { links.threw.push(`${p}: ${String((e as Error).message ?? e).split("\n")[0]!.slice(0, 120)}`); }
      zoom = await page.evaluate(() => Number(getComputedStyle(document.documentElement).zoom) || 1).catch(() => 1);
      // Every button shows where the keyboard is, and the whole ring is seen. Tab first, so the browser takes the focus as
      // the keyboard's (:focus-visible); then each button is focused in place. A ring is an outline 2 px or wider, or a
      // shadow, edge or fill that changes (the kit's .card and .seg do that). It is cut off when an ancestor that clips
      // (overflow other than visible) ends inside it and cannot scroll further that way: the row of chips that scrolls
      // sideways with no padding, an app's find. Not counted: the same things the size check leaves out, and a button
      // scrolled out of its box.
      await page.keyboard.press("Tab").catch(() => null);
      const rings = await page.evaluate(() => {
        const out: string[] = [];
        const px = (v: string) => parseFloat(v) || 0;
        const still = document.createElement("style");
        still.textContent = "*, *::before, *::after { transition: none !important; animation: none !important; }";
        document.head.append(still);
        const was = document.activeElement as HTMLElement | null;
        const els = [...document.querySelectorAll<HTMLElement>('button, a.btn, [role="button"], input[type="button"], input[type="submit"]')]
          .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden" && !(e as HTMLButtonElement).disabled && e.tabIndex >= 0
            && !e.closest('[hidden], dialog:not([open]), .linkish, .src-chip, .kfiles, .tc-param, [aria-hidden="true"], [inert], .maplibregl-ctrl'));
        for (const e of els.slice(0, 300)) {
          (document.activeElement as HTMLElement | null)?.blur?.();
          const c0 = getComputedStyle(e), rest = [c0.boxShadow, c0.borderTopColor, c0.backgroundColor, c0.outlineStyle + c0.outlineWidth].join("|");
          e.focus({ preventScroll: true });
          if (document.activeElement !== e) continue;
          const c = getComputedStyle(e), w = c.outlineStyle === "none" ? 0 : px(c.outlineWidth), off = px(c.outlineOffset);
          const name = `${(e.className || e.tagName).toString().trim().split(/\s+/).slice(0, 3).join(".")} "${(e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 18)}"`;
          if (w < 2 && [c.boxShadow, c.borderTopColor, c.backgroundColor, c.outlineStyle + c.outlineWidth].join("|") === rest) { out.push(`no ring: ${name}`); continue; }
          const g = w >= 1 ? off + w : 0;
          if (g <= 0) continue;   // drawn inside the button: nothing outside it to cut
          const r = e.getBoundingClientRect();
          for (let a = e.parentElement; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
            const s = getComputedStyle(a), cx = s.overflowX !== "visible", cy = s.overflowY !== "visible";
            if (!cx && !cy) continue;
            const b = a.getBoundingClientRect(), L = b.left + px(s.borderLeftWidth), R = b.right - px(s.borderRightWidth), T = b.top + px(s.borderTopWidth), B = b.bottom - px(s.borderBottomWidth);
            if (r.left < L - 0.5 || r.right > R + 0.5 || r.top < T - 0.5 || r.bottom > B + 0.5) break;   // scrolled out of its box
            const more = { l: a.scrollLeft > 0.5, r: a.scrollLeft + a.clientWidth < a.scrollWidth - 0.5, t: a.scrollTop > 0.5, b: a.scrollTop + a.clientHeight < a.scrollHeight - 0.5 };
            const cut = (cx && ((r.left - g < L - 0.5 && !more.l) || (r.right + g > R + 0.5 && !more.r))) || (cy && ((r.top - g < T - 0.5 && !more.t) || (r.bottom + g > B + 0.5 && !more.b)));
            if (cut) { out.push(`cut off by ${(a.className || a.tagName).toString().trim().split(/\s+/).slice(0, 2).join(".")}: ${name}`); break; }
          }
        }
        (document.activeElement as HTMLElement | null)?.blur?.();
        was?.focus?.({ preventScroll: true });
        still.remove();
        return out;
      }).catch(() => [] as string[]);
      for (const f of rings) ringless.add(`${p} ${f}`);
      // The kit's own links again at a desk's width, where a table is a table and not cards. What QA found there: a link's
      // box over the next row's link, and a table's wrapper that scrolled 3 px down.
      await page.setViewport({ width: 1280, height: 800 });
      await Bun.sleep(250);
      try { takeLinks(await page.evaluate(linkTargets, KIT_LINK_PARTS, LINK_MIN, LINK_MIN_WIDE), p, false); }
      catch (e) { links.threw.push(`${p} at 1280 px: ${String((e as Error).message ?? e).split("\n")[0]!.slice(0, 120)}`); }
      await page.setViewport({ width: 390, height: 844 });
    }
  } finally { await browser.close(); }
  const lines = [...seen].map(([h, s]) => `FAIL ${h}: ${[...s].join(" | ")} (serve it from our own host or the CDN, or name a host we run in app.yaml origins:)`);
  const also = used.size ? ` (allowed and used: ${[...used].join(", ")})` : "";
  lines.unshift(seen.size ? `FAIL ${paths.length} pages: ${seen.size} host${seen.size === 1 ? "" : "s"} we do not run loaded from${also}` : `OK   ${paths.length} pages load nothing from a host we do not run${also}`);
  const hov = [...loose];
  lines.push(hov.length ? `FAIL ${hov.length} :hover rule${hov.length === 1 ? "" : "s"} not under @media (hover: hover) (a phone keeps the last tap hovered; kit #27): ${hov.slice(0, 12).join(" | ")}` : `OK   every :hover on ${paths.length} pages is under @media (hover: hover)`);
  // one entry a kind of button (its class, words and size), with the pages it is on counted: the same pill on 30 pages
  // is one thing to fix
  const kinds = new Map<string, string[]>();
  for (const x of tiny) { const at = x.indexOf(" "); const k = x.slice(at + 1); kinds.set(k, [...(kinds.get(k) ?? []), x.slice(0, at)]); }
  const sm = [...kinds].map(([k, ps]) => `${k} (${ps.length > 1 ? `${ps.length} pages` : ps[0]})`);
  lines.push(sm.length ? `FAIL ${sm.length} kind${sm.length === 1 ? "" : "s"} of button under 44 by 44 px at a phone's width: ${sm.slice(0, 20).join(" | ")}` : `OK   every button on ${paths.length} pages is 44 by 44 px or more at a phone's width${zoom !== 1 ? ` (in the page's px; the app runs at html zoom ${zoom}, so on screen ${Math.round(44 * zoom)} px)` : ""}`);
  const byKind = (set: Set<string>) => { const m = new Map<string, string[]>(); for (const x of set) { const at = x.indexOf(" "); const k = x.slice(at + 1); m.set(k, [...(m.get(k) ?? []), x.slice(0, at)]); } return [...m].map(([k, ps]) => `${k} (${ps.length > 1 ? `${ps.length} pages` : ps[0]})`); };
  const lkKit = byKind(links.kit), lkOwn = byKind(links.own);
  if (links.threw.length) lines.push(`FAIL the link rule could not be measured on ${links.threw.length} page${links.threw.length === 1 ? "" : "s"}, so nothing is known of their links: ${links.threw.slice(0, 8).join(" | ")}`);
  lines.push(lkKit.length ? `FAIL ${lkKit.length} kind${lkKit.length === 1 ? "" : "s"} of link in the kit's own parts that a press does not land on over ${LINK_MIN} px, or that is under ${LINK_MIN_WIDE} px wide, or whose box leaves its row or lies over another link (a record's title, a table cell's link, a breadcrumb's links, the frame, class="standalone"; measured by where a press lands, at a phone's width and at 1280 px; kit #78): ${lkKit.slice(0, 20).join(" | ")}`
    : `OK   links at a phone's width: ${links.alone} alone on their line${links.measured < links.alone ? ` (${links.measured} measured: the first 600 of a page)` : ""}${lkOwn.length ? `, a press lands on those in the kit's own parts over ${LINK_MIN} px or more` : `, a press lands on each over ${LINK_MIN} px or more`}, and their boxes stay in their rows at 1280 px too; ${links.inText} in running text, not held`);
  // An app's own short links (ruled): a note, a failure from OWN_LINKS_FAIL_FROM on.
  if (lkOwn.length) lines.push(`${ownFail ? "FAIL" : "note"} ${lkOwn.length} kind${lkOwn.length === 1 ? "" : "s"} of link alone on ${lkOwn.length === 1 ? "its" : "their"} line that a press lands on over less than ${LINK_MIN} px, or under ${LINK_MIN_WIDE} px wide, in the app's own markup (the link rule, docs/buttons.md: give each class="standalone", or make it a .btn, a card or a row of ul.records; a breadcrumb's links take class="crumbs" on the trail; a link with words beside it on its line is exempt${ownFail ? "" : `; from kit v${OWN_LINKS_FAIL_FROM} this fails the check`}): ${lkOwn.slice(0, 16).join(" | ")}${lkOwn.length > 16 ? ` | and ${lkOwn.length - 16} more` : ""}`);
  const rk = new Map<string, string[]>();
  for (const x of ringless) { const at = x.indexOf(" "); const k = x.slice(at + 1); rk.set(k, [...(rk.get(k) ?? []), x.slice(0, at)]); }
  const rg = [...rk].map(([k, ps]) => `${k} (${ps.length > 1 ? `${ps.length} pages` : ps[0]})`);
  lines.push(rg.length ? `FAIL ${rg.length} kind${rg.length === 1 ? "" : "s"} of button whose focus ring is missing or cut off (kit #78; a ring is 2 px or more, and a box that clips needs padding of the ring's reach): ${rg.slice(0, 20).join(" | ")}` : `OK   every button on ${paths.length} pages shows a focus ring, all of it`);
  let cspOk = true;
  if (policy) {
    const flat = (x: string) => x.replace(/\s+/g, " ").trim();
    if (!sent) { cspOk = false; lines.push("FAIL the page sends no Content-Security-Policy: `kit csp --install` puts it in the site's nginx file"); }
    else if (flat(sent) !== flat(policy)) { cspOk = false; lines.push(`FAIL the page's Content-Security-Policy is not the one app.yaml gives (origins changed? \`kit csp --install\`): it sends "${flat(sent).slice(0, 200)}"`); }
    else if (broke.size) { cspOk = false; lines.push(`FAIL ${broke.size} thing${broke.size === 1 ? "" : "s"} the page's policy would refuse (report only today; serve it from our own host or the CDN, or name a host we run in app.yaml origins:): ${[...broke].slice(0, 12).map(([w, ps]) => `${w} (${ps.size > 1 ? `${ps.size} pages` : [...ps][0]})`).join(" | ")}`); }
    else lines.push(`OK   the page sends its policy (report only) and ${paths.length} pages keep to it`);
  }
  return { ok: seen.size === 0 && hov.length === 0 && sm.length === 0 && rg.length === 0 && lkKit.length === 0 && links.threw.length === 0 && !(ownFail && lkOwn.length > 0) && cspOk, lines };
}
