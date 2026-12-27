#!/usr/bin/env bun
// `kit`: the commands every app on the kit runs: the page language, the check, the widget index, the words.
// An app's package.json gets it as a bin from the kit dependency: `bunx kit check`, or `kit check` from its scripts.
// Who the app is comes from its own src/app.config.ts, so nothing here names an app.
//
//   kit --help | kit <command> --help               this text, or that command's part of it (-h too); nothing runs. A
//                                                   flag or a word a command does not take is refused, and nothing
//                                                   runs (bin/usage.ts)
//
//   kit check [--proxy SPEC]...                     everything, ending in ALL OK or in what failed: the page files, the
//                                                   manifest (app.yaml), the words, typecheck, lint, bun audit, the
//                                                   build, scripts/check-site.ts in Chrome on the built site, every
//                                                   page for anything loaded from another host, and the pages' data.
//                                                   A pass writes the commit into out/check-ok
//   kit check --steps a,b                           typecheck, lint and build, then only the named steps of
//                                                   scripts/check-site.ts (it reads KIT_CHECK_STEPS; "none" runs
//                                                   none). It is a look, not a pass: out/check-ok is left alone
//   kit gen [--check]                               src/pages/NAME.page.yaml to src/gen (docs/app-language.md). --check
//                                                   writes nothing and fails when src/gen is not what it would write
//   kit pick <shape> [--count N] [--fields a,b]     which widget for data of this shape, from the widget index;
//                                                   --list names the shapes and the kinds of field, --json gives the
//                                                   answer as data, --primer the table in the primer
//   kit serve [dist] [--port N] [--proxy SPEC]...   serve a build on this computer as a static host would
//   kit card                                        write into dist/ what a host serves beside the pages: the card, the
//                                                   words (/copy, /words.json), the preview picture's tags. After an
//                                                   app's own build, for one that does not run kit check
//   kit copy [--missing LANG]                       the app's words (src/copy) and how far each language has come; the
//                                                   keys LANG lacks, with their English
//   kit copy --carry [--write]                      an app's translations carried to its page files' words where the
//                                                   English is the same
//   kit glossary [file] [--check]                   src/glossary.yaml to public/glossary.json (docs/glossary.md)
//   kit plan <file> [--width N] [--theme T] [--out F]   a workflow drawn as SVG (docs/plan.md)
//   kit commit -m MSG | -F FILE -- PATH...          commit only the named paths, run the app's own check on that commit
//                                                   and push when it passes; --recheck checks a commit made before
//
// SPEC is PREFIX=URL or ~REGEX=URL, for an app that talks to a service of its own: a URL with a path (or a trailing /)
// replaces the prefix, and one without keeps the path. /api/=http://127.0.0.1:9000 sends /api/x to /api/x there.
// scripts/data.sh, if the app has one, runs before every build.
import { chromeMissing } from "./chrome";
import { $ } from "bun";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { renderPlan, type Plan } from "../src/lib/plan";
import { configWords } from "../src/lib/configWords";
import type { AppConfig } from "../src/app";
import { SERVICES, servicesOf, type AppServices } from "../src/services.js";
import { ALWAYS, declaredOrigins, outsideLoads } from "./outside";
import { canonicalStep, rawPages } from "./canonical";
import { vignetteStep } from "./vignette";
import { type Declared, pageData, standard, writeups } from "./pagedata";
import { PIPE, pipeTo, wantsSocket, type Pipe } from "./wspipe";
import { sharingStep } from "./sharingcheck";
import { CSP_HEADER, cspPolicy, servedPolicy } from "./csp";
import { headFiles, type HeadPage } from "./heads";
import { shellHead, shellLine, type Website } from "./shellhead";
import { cdnStandIn } from "./cdnstandin";
import { recordedCommit } from "./light";
import { fleetStandIn } from "./fleetstandin";
import { accentProblems, kindProblems } from "../src/lib/kinds";
import type { Theme } from "../src/lib/theme-types";
import { ceilingMinutes, withCeiling } from "./ceiling";
import { auditSummary } from "./audit";
import { missingKeys, publishedCopy, recordedWords } from "./copyout";
import { inlineWords } from "./inline";
import { declaredPages, pagePaths, pagesLine } from "./pagepaths";
import { type AppSide, pageWords as genWords, stale as genStale, writeGen } from "./pagelang/gen";
import { glossaryStale, writeGlossary } from "./glossary";
import { PageFault } from "./pagelang/fault";
import { pickMain, pickNotes } from "./pick";
import { carryMain } from "./copycarry";
import { openModes } from "./webroot";
import { asked, helpText } from "./usage";

const die = (msg: string): never => { console.error(`kit: ${msg}`); process.exit(1); };
// what was asked, held to what each command takes before anything runs (bin/usage.ts)
const ask = asked(process.argv.slice(2));
if ("help" in ask) { console.log(helpText(readFileSync(new URL(import.meta.url), "utf8"), ask.help ?? undefined)); process.exit(0); }
if ("wrong" in ask) die(ask.wrong);
const { run: cmd, args } = ask as { run: string; args: string[] };
const flag = (name: string) => { const i = args.indexOf(name); if (i < 0) return false; args.splice(i, 1); return true; };
const opt = (name: string) => { const out: string[] = []; let i; while ((i = args.indexOf(name)) >= 0) { out.push(args[i + 1] ?? die(`${name} needs a value`)); args.splice(i, 2); } return out; };

/** The app this is run in: its host, whether it has accounts, and the port of its own API, from src/app.config.ts. */
async function appInfo(): Promise<{ host: string; site: string; name: string; paths: string[]; skipped: string[]; prefix: string }> {
  const file = resolve("src/app.config.ts");
  if (!existsSync(file)) die("run this in an app's directory (no src/app.config.ts here)");
  const mod = await import(file) as Record<string, { site?: string; name?: string; api?: { port?: number }; pages?: { path?: string; reads?: unknown; state?: unknown; writeup?: unknown }[]; reads?: unknown; sharing?: unknown; prefix?: string } | undefined>;
  const app = mod.APP ?? Object.values(mod).find((v) => v && typeof v === "object" && "site" in v);
  if (!app?.site) die("src/app.config.ts exports no config with a site");
  const host = new URL(app!.site!).host;
  // the pages to open for the outside-loads step (bin/outside.ts): the config's own, without a parameter in them every
  // one (the first 30 only until then, with nothing said); the ones it cannot open are named (pagesLine)
  const { paths, skipped } = pagePaths(app!.pages);
  const samples = pagePaths(app!.pages).samples;   // the sample addresses among them, for the line the check prints
  // the page table as the data step reads it (bin/pagedata.ts): each page's reads, default state and writeup and each
  // sample address a page with a parameter names, with what the page asks for there
  const pages = declaredPages(app!.pages) as Declared[];
  return { site: app!.site!, name: app!.name ?? "", host, paths, skipped, ...(samples ? { samples } : {}), pages, reads: app!.reads, sharing: app!.sharing, prefix: app!.prefix ?? "" };
}

/** The app's manifest (app.yaml, beside src/), held to
 *  src/app.config.ts and package.json: the same name, site and api port, and api/'s kitapi on package.json's kit tag.
 *  Returns what is wrong, or null for an app with no manifest yet (told, not failed: the kit's rule is to have one). */
function manifestProblems(info: Awaited<ReturnType<typeof appInfo>>): { id: string; wrong: string[] } | null {
  if (!existsSync("app.yaml")) return null;
  const m = Bun.YAML.parse(readFileSync("app.yaml", "utf8")) as { id?: string; name?: string; site?: string; what?: string; api?: { port?: number }; private?: unknown; nginx?: { headers?: unknown } } | null;
  const wrong: string[] = [];
  if (!m || typeof m !== "object") return { id: "", wrong: ["app.yaml is not a mapping"] };
  for (const k of ["id", "name", "what"] as const) if (typeof m[k] !== "string" || !m[k]!.trim()) wrong.push(`app.yaml has no ${k}`);
  if (m.id && !/^[a-z0-9][a-z0-9-]*$/.test(m.id)) wrong.push(`app.yaml's id "${m.id}" is not lower case letters, digits and hyphens`);
  if (m.name !== info.name) wrong.push(`app.yaml names it "${m.name}", src/app.config.ts "${info.name}"`);
  if (m.site !== info.site) wrong.push(`app.yaml's site is ${m.site}, src/app.config.ts's ${info.site}`);
  return { id: m.id ?? "", wrong };
}

interface Proxy { match: (p: string) => string | null; to: string; label: string }

/** PREFIX=URL or ~REGEX=URL. Returns the matcher, which gives the upstream path for a request path, or null. */
function proxy(spec: string): Proxy {
  const eq = spec.lastIndexOf("=http");   // a regex may hold "=" itself; the URL is always http(s)
  if (eq < 1) die(`a proxy is PREFIX=URL or ~REGEX=URL, not ${spec}`);
  const left = spec.slice(0, eq), to = spec.slice(eq + 1);
  const strip = new URL(to).pathname !== "/" || to.endsWith("/");
  const base = to.replace(/\/$/, "");
  if (left.startsWith("~")) {
    const re = new RegExp(left.slice(1));
    return { label: spec, to, match: (p) => (re.test(p) ? `${base}${p}` : null) };
  }
  return { label: spec, to, match: (p) => (p.startsWith(left) ? (strip ? `${base}/${p.slice(left.length)}` : `${base}${p}`) : null) };
}

async function freePort(): Promise<number> {
  return await new Promise((ok) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const a = s.address(); s.close(() => ok(typeof a === "object" && a ? a.port : 0)); }); });
}

function serve(dist: string, port: number, proxies: Proxy[], host: string, proto = "https", hostname = "127.0.0.1", by: "serve" | "check" = "check") {
  const root = resolve(dist);
  // the page's policy, as nginx sends it live (bin/csp.ts); under kit check without the report address, since a check's
  // violations are read in the page (bin/outside.ts), not posted to the account service; under kit serve with it, so
  // kit live against a served build reads what nginx sends
  const page = { "cache-control": "no-cache", [CSP_HEADER]: servedPolicy(declaredOrigins(), by) };
  if (!existsSync(join(root, "index.html"))) die(`${root} has no index.html: build first`);
  return Bun.serve<Pipe>({
    port, hostname,
    // nginx waits 60 s on an API live; Bun's own 10 s cut a slow read short on a busy box
    idleTimeout: 60,
    // a websocket to a proxied path is passed through (a page file's `feed:`; bin/wspipe.ts)
    websocket: PIPE,
    async fetch(req, server) {
      const u = new URL(req.url);
      for (const p of proxies) {
        const up = p.match(u.pathname);
        if (up === null) continue;
        if (wantsSocket(req)) return server.upgrade(req, { data: pipeTo(up, u.search) }) ? undefined : new Response("not a websocket", { status: 400 });
        const headers = new Headers(req.headers);
        // the site is named by Host, as nginx writes it (the sign-in hole, the account service and kitapi read Host only).
        // X-Forwarded-Host is said too, the same, for an API on an older kitapi, which read it first
        headers.set("host", host);
        headers.set("x-forwarded-host", host);
        headers.set("x-forwarded-proto", proto);
        // as nginx does: who asked, so an API tells a reader through a proxy from a caller on its own box
        headers.set("x-real-ip", server.requestIP(req)?.address ?? "127.0.0.1");
        // decompress: false keeps the body as the service sent it, so its Content-Encoding still describes it (Bun's fetch
        // unzips by default and the header would then tell the browser to unzip plain bytes)
        const r = await fetch(`${up}${u.search}`, { method: req.method, headers, redirect: "manual", decompress: false,
          body: req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer() }).catch(() => null);
        return r ?? new Response(`${p.to} unreachable`, { status: 502 });
      }
      // a stand-in for the CDN's short links, for an app that names /__short as its shortener (the kit's example does, so
      // its check sees the share panel on short links with nothing asked of the live CDN): one link a channel, the page's
      // words, a picture. A page shared with ?noshort gets none, as when the CDN does not answer.
      if (u.pathname === "/__short/api/v1/share" && req.method === "POST") {
        const b = await req.json().catch(() => ({})) as { url?: string; lang?: string; channels?: string[] };
        if (!b.url || /[?&]noshort\b/.test(b.url)) return Response.json({});
        const at = new URL(b.url), slug = (c: string) => `${at.pathname.replace(/[^a-z0-9]+/gi, "") || "home"}-${b.lang ?? "en"}-${c}`;
        return Response.json({ links: Object.fromEntries((b.channels ?? ["link"]).map((c) => [c, `${u.origin}/__short/s/${slug(c)}`])), title: "A page", blurb: "Its blurb, from the page table.", app: host,
          picture: `${u.origin}/__short/card.svg` });
      }
      // and for its vignettes (the sharing engine's E2): one vignette a share, its links on this copy's own origin under
      // /vignette/<id> with each channel's tag; the id follows the page and language, so a check knows it. A page shared
      // with ?noshort gets none (an empty answer, which the panel takes as a refusal: a status of 400 or more would be an
      // error in the page's console), and the panel falls back to the short links above.
      if (u.pathname === "/__short/api/v1/vignettes" && req.method === "POST") {
        const b = await req.json().catch(() => ({})) as { url?: string; lang?: string };
        if (!b.url || /[?&]noshort\b/.test(b.url)) return Response.json({});
        const at = new URL(b.url), id = `kv${(at.pathname.replace(/[^a-z0-9]+/gi, "").toLowerCase() || "home").slice(0, 10)}${(b.lang ?? "en").slice(0, 2)}`;
        const tags: Record<string, string> = { link: "", copy: "/c", qr: "/q", native: "/n", messages: "/m", email: "/e", social: "/s" };
        return Response.json({ id, link: `${u.origin}/vignette/${id}`, links: Object.fromEntries(Object.entries(tags).map(([c, t]) => [c, `${u.origin}/vignette/${id}${t}`])),
          title: "A page", blurb: "Its blurb, from the page table.", app: host, picture: `${u.origin}/__short/card.svg` }, { status: 201 });
      }
      // the page's card drawn for an address and kept nowhere (the panel's picture before any vignette is made): the same
      // picture; none for a page shared with ?noshort, as when the CDN does not answer
      if (u.pathname === "/__short/api/v1/card" && req.method === "GET") {
        if (/[?&]noshort\b/.test(u.searchParams.get("url") ?? "")) return Response.json({});   // not a picture (a refusal would be a console error)
        return Response.redirect(`${u.origin}/__short/card.svg`, 302);
      }
      if (u.pathname === "/__short/card.svg") return new Response('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#20603c"/><rect x="60" y="60" width="1080" height="510" rx="24" fill="#f4f1ea"/><rect x="120" y="150" width="620" height="70" fill="#16202b"/><rect x="120" y="270" width="900" height="26" fill="#55632d"/><rect x="120" y="320" width="760" height="26" fill="#55632d"/></svg>',
        { headers: { "content-type": "image/svg+xml" } });
      let path = decodeURIComponent(u.pathname);
      if (path.includes("..")) return new Response("no", { status: 400 });
      // a folder answers as nginx's try_files $uri $uri/ /index.html does: asked for without its slash it goes to it, and
      // with no index.html in it the answer is 403, not the app. An app's /sim was a page and public/sim a folder (the
      // wasm's); here it served the app and the check passed, live it was a 403
      const dir = statSync(join(root, path), { throwIfNoEntry: false })?.isDirectory() ?? false;
      if (dir && !path.endsWith("/")) return Response.redirect(`${path}/${u.search}`, 301);
      if (dir) {
        if (!await Bun.file(join(root, path, "index.html")).exists()) return new Response("forbidden: a folder with no index.html", { status: 403 });
        path += "index.html";
      }
      const f = Bun.file(join(root, path));
      if (await f.exists()) return new Response(f, { headers: path === "/index.html" ? page : /\/(index\.html|sw\.js|manifest\.webmanifest)$/.test(path) ? { "cache-control": "no-cache" } : {} });
      // a missing file with an extension is 404 (a check must see a missing asset), unless the browser is navigating to it:
      // then it is a page whose address holds a dot and the app answers, as nginx's try_files $uri $uri/ /index.html gives
      // it live
      const navigating = req.headers.get("sec-fetch-mode") === "navigate" || /\btext\/html\b/.test(req.headers.get("accept") ?? "");
      if (/\.[a-z0-9]+$/i.test(path) && !navigating) return new Response("not found", { status: 404 });
      return new Response(Bun.file(join(root, "index.html")), { headers: page });
    },
  });
}

async function proxiesFor(): Promise<{ proxies: Proxy[]; host: string }> {
  const app = await appInfo();
  const proxies = opt("--proxy").map(proxy);
  return { proxies, host: app.host };
}

async function step(name: string, run: () => Promise<unknown>): Promise<boolean> {
  console.log(`\n== ${name}`);
  try { await run(); return true; } catch (e) { const out = (e as { stderr?: Buffer }).stderr?.toString(); if (out) console.error(out); console.log(`FAIL ${name}`); return false; }
}

/** An app's scripts/check-site.ts against a site, under the ceiling (bin/ceiling.ts). Throws when it fails or never ends. */
async function siteStep(origin: string, env: Record<string, string | undefined>): Promise<void> {
  const max = ceilingMinutes();
  // in kit check no browser the script launches reaches a production host (bin/nohosts.ts); kit live's reach the site
  const none = process.env.KIT_NO_HOSTS === "1" ? ["--preload", join(import.meta.dir, "nohosts.ts")] : [];
  const r = await withCeiling(["bun", "run", ...none, "scripts/check-site.ts", origin], env, max);
  if (r.timedOut) { console.log(`FAIL the site in Chrome: no end after ${max} min (KIT_CHECK_TIMEOUT sets the ceiling, in minutes)`); throw new Error("no end"); }
  console.log(`the site in Chrome took ${r.minutes < 1 ? "under a minute" : `${Math.round(r.minutes)} min`} (ceiling ${max})`);
  if (r.code) throw new Error(`exit ${r.code}`);
}

const data = async () => { if (existsSync("scripts/data.sh")) await $`./scripts/data.sh`; };
// what a crawler and tm://'s http mount read to find an app's pages: dist/sitemap.xml from the page table the build
// already writes (dist/seo.json, the pages marked index), and a Sitemap line in robots.txt. An app that ships its own
// sitemap.xml keeps it. Written after every build, so no app's vite config changes.
function findable(): string {
  if (!existsSync("dist/seo.json")) return "no dist/seo.json, so no sitemap";
  const seo = JSON.parse(readFileSync("dist/seo.json", "utf8")) as { site?: string; pages?: { path: string; index?: boolean }[] };
  if (!seo.site) return "no site yet, so no sitemap";
  const site = seo.site.replace(/\/$/, "");
  if (!existsSync("dist/sitemap.xml")) {
    const esc = (u: string) => u.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const urls = (seo.pages ?? []).filter((p) => p.index && !p.path.includes(":")).map((p) => `  <url><loc>${esc(site + p.path)}</loc></url>`);
    writeFileSync("dist/sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`);
  }
  const robots = existsSync("dist/robots.txt") ? readFileSync("dist/robots.txt", "utf8") : "User-agent: *\nAllow: /\nDisallow: /api/\n";
  if (!/^sitemap:/im.test(robots)) writeFileSync("dist/robots.txt", `${robots.replace(/\n*$/, "\n")}Sitemap: ${site}/sitemap.xml\n`);
  const n = (readFileSync("dist/sitemap.xml", "utf8").match(/<loc>/g) ?? []).length;
  return `sitemap.xml: ${n} pages; robots.txt names it`;
}

// The app's station card: dist/card.json, the one object world's map and tinykit's Home read in place of three
// (apps.json, the marks, rooms.json). From app.yaml (id, name, what, site, order, line), src/app.config.ts (the mark,
// the theme it opens in, the page table as its rooms, the app's own words and facts in
// `card`), the git log (commits in 60 days, the last commit's day) and package.json (the kit tag pinned). Written after
// every build like the sitemap, so no app's vite config changes; nothing in it is typed in. The shape is lib/card.ts.
const KIT_PAGES = new Set(["/theme", "/app", "/account", "/files", "/share", "/developers"]);
async function card(): Promise<{ ok: boolean; line: string }> {
  if (!existsSync("app.yaml")) return { ok: true, line: "no app.yaml, so no card.json" };
  if (!existsSync("dist")) return { ok: false, line: "card.json: no dist/ to write it in" };
  const m = Bun.YAML.parse(readFileSync("app.yaml", "utf8")) as { id?: string; name?: string; site?: string; what?: string; order?: number; line?: string } | null;
  if (!m?.id) return { ok: false, line: "card.json: app.yaml has no id" };
  const mod = await import(resolve("src/app.config.ts")) as Record<string, AppConfig | undefined>;
  const cfg = mod.APP ?? Object.values(mod).find((v) => v && typeof v === "object" && "site" in v);
  if (!cfg) return { ok: false, line: "card.json: src/app.config.ts exports no config" };
  const { BUILT_IN } = await import("../src/lib/theme");
  const { cleanStation, isDark } = await import("../src/lib/card");
  const site = (m.site ?? cfg.site ?? "").replace(/\/$/, "");
  const abs = (p: string | undefined) => (p ? (/^https?:/.test(p) ? p : `${site}${p}`) : null);
  // the theme the app opens in: its default, or the light one of the pair when it follows the device
  const pick = !cfg.theme?.default || cfg.theme.default === "auto" ? cfg.theme?.light ?? "paper" : cfg.theme.default;
  const t = [...(cfg.theme?.extra ?? []), ...BUILT_IN].find((x) => x.id === pick) ?? BUILT_IN[0];
  const theme = { id: t.id, name: t.name, ground: t.colors.ground, sheet: t.colors.sheet, ink: t.colors.ink, brand: t.colors.brand, dark: isDark(t.colors.ground) };
  // the git log: every branch, only commits that touch this folder (an app that is one folder of a bigger repo)
  const since = new Date(Date.now() - 59 * 86400e3).toLocaleDateString("en-CA");
  const days = (await $`git log --all --since=${since} --format=%cs -- .`.text().catch(() => "")).split("\n").filter(Boolean);
  const last = (await $`git log -1 --format=%cs -- .`.text().catch(() => "")).trim() || null;
  const pkg = readFileSync("package.json", "utf8");
  const tag = pkg.match(/kit\.git#(v[\d.]+)/)?.[1] ?? (/"@tinymachines\/kit": "file:/.test(pkg) ? `v${JSON.parse(readFileSync(join(import.meta.dir, "../package.json"), "utf8")).version}` : null);
  const facts = [{ k: "commits in 60 days", v: String(days.length) }, ...(last ? [{ k: "last commit", v: last, at: last }] : []), ...(tag ? [{ k: "the kit", v: tag }] : []), ...(cfg.card?.facts ?? [])];
  const rooms = cfg.pages.filter((p) => p.index && !KIT_PAGES.has(p.path) && !p.path.includes(":")).map((p) => ({ path: p.path, title: p.title, kicker: p.kicker, description: p.description }));
  const raw = {
    kind: "station", id: m.id, name: m.name ?? cfg.name, what: m.what ?? cfg.tagline, kicker: cfg.card?.kicker, line: cfg.card?.line ?? m.line, site: site || undefined,
    mark: { light: abs(cfg.logo), dark: abs(cfg.logoDark), ground: theme.ground, brand: theme.brand }, theme, family: cfg.card?.family ?? null, facts,
    actions: site ? [{ kind: "open", label: `Open ${m.name ?? cfg.name}`, href: site }] : [], rooms, roomsWhy: rooms.length ? undefined : "no pages marked for the index",
    order: m.order, generated: new Date().toISOString().replace(/\.\d+Z$/, "Z"),
  };
  const station = cleanStation(raw);
  if (!station) return { ok: false, line: `card.json: not a station (id ${m.id}, name ${raw.name}, what ${raw.what ? "set" : "missing"}, site ${site || "none"})` };
  writeFileSync("dist/card.json", JSON.stringify(station, null, 1) + "\n");
  const f = `${(await fleet("dist", servicesOf(cfg).fleet)).line}; ${preview(site, servicesOf(cfg).cdn)}`;
  return { ok: true, line: `${f}; card.json: ${station.id} on ${station.theme?.name}, ${station.facts.length} facts, ${station.rooms.length} rooms${station.site ? "" : ", no site yet"}` };
}

// The page's own head, for a link preview. A crawler never runs the app, so it reads index.html's head as it is, and
// every app's said og:image "/logo.svg": no address a crawler can use, and no picture a preview takes. After the
// build, the picture becomes the app's large card on the kit's CDN, with its size, so a pasted link opens as a large
// panel. An app that names a picture of its own (an https address, or a PNG or JPEG on its site) keeps it, made
// absolute. A site that is not real yet is left.
function preview(site: string, cdn: string | null): string {
  const file = "dist/index.html";
  let host = "";
  try { host = new URL(site).hostname; } catch { /* no site yet */ }
  if (!host || /(^|\.)(invalid|test|example|localhost)$/.test(host) || !existsSync(file)) return "the page's preview picture: left (no site of its own yet)";
  let html = readFileSync(file, "utf8");
  const m = html.match(/<meta\s+property="og:image"\s+content="([^"]*)"\s*\/?>/);
  const own = m?.[1] ?? "";
  if (!cdn && !/\.(png|jpe?g|webp)(\?.*)?$/i.test(own)) return "the page's preview picture: left (no card service: name a PNG or JPEG of the app's own as og:image in index.html)";
  const card = `${cdn}/api/v1/card?url=${encodeURIComponent(`https://${host}/`)}`;
  const keep = /\.(png|jpe?g|webp)(\?.*)?$/i.test(own);
  const image = keep ? new URL(own, `https://${host}/`).href : card;
  const tags = [`<meta property="og:image" content="${image}" />`,
    ...(keep ? [] : ['<meta property="og:image:type" content="image/png" />', '<meta property="og:image:width" content="1200" />', '<meta property="og:image:height" content="630" />']),
    ...(/name="twitter:image"/.test(html) ? [] : [`<meta name="twitter:image" content="${image}" />`])].join("\n    ");
  html = m ? html.replace(m[0], tags) : html.replace("</head>", `    ${tags}\n  </head>`);
  if (!/name="twitter:card"/.test(html)) html = html.replace("</head>", '    <meta name="twitter:card" content="summary_large_image" />\n  </head>');
  writeFileSync(file, html);
  return `the page's preview picture: ${keep ? `its own (${image})` : "the app's large card on the CDN"}`;
}

// The fleet: every app on the kit, for the header's app pad (components/AppPad). Written beside card.json after every
// build from tinykit's atlas (its /data/apps.json, the apps' manifests joined at its build), each app's mark copied
// in, so the pad needs no other site at runtime and works offline. KIT_FLEET names another atlas. A miss (no network)
// is said and skipped: the pad then has nothing to show and its button stays away. The atlas may name where its live
// list is (`live`), copied here, and the pages read that at run time (lib/fleet). The app that is the atlas (tinykit:
// its build has just written dist/data/apps.json from the manifests) reads its own new one, not the live site's of a
// deploy ago: its pad, and a launcher, which serves its build, then list a new app the moment it deploys,
// not at the deploy after.
const FLEET_SAID = process.env.KIT_FLEET;   // named by whoever runs this, before a check names its own (bin/fleetstandin.ts)
/** Writes fleet.json and fleet/ in `root` (a build's dist, or any folder with a data/apps.json in it: `kit fleet`,
 * for an atlas that rebuilds its list between deploys). ok: the list was written. */
async function fleet(root = "dist", from: string | null = SERVICES.fleet): Promise<{ ok: boolean; line: string }> {
  const fleetUrl = () => (from === null ? null : process.env.KIT_FLEET ?? from);   // an app that names none has none, a check's stand-in or not
  try {
    type Atlas = { generated: string; live?: unknown; apps: { id: string; name: string; site?: string; logo: string | null; logoDark: string | null;
      theme: { ground: string; brand: string; dark: boolean } | null; order?: number }[] };
    // (a build with a data/apps.json of some other shape is not the atlas: it asks the live one, as every app does)
    let atlas = !FLEET_SAID && existsSync(join(root, "data/apps.json")) ? (JSON.parse(readFileSync(join(root, "data/apps.json"), "utf8")) as Atlas) : null;
    if (atlas && !(typeof atlas.generated === "string" && Array.isArray(atlas.apps) && atlas.apps.length && atlas.apps.every((a) => typeof a?.id === "string" && typeof a?.name === "string" && "theme" in a))) atlas = null;
    const own = atlas !== null;
    if (!atlas) {
      if (!fleetUrl()) return { ok: true, line: "fleet.json: none (no app list named: services.fleet)" };
      const r = await fetch(fleetUrl()!, { signal: AbortSignal.timeout(10000) });
      if (!r.ok) return { ok: false, line: `fleet.json: skipped (the atlas answered ${r.status})` };
      atlas = (await r.json()) as Atlas;
    }
    mkdirSync(join(root, "fleet"), { recursive: true });
    const bytes = async (src: string): Promise<Uint8Array | null> => {
      if (own && src.startsWith("/") && !src.startsWith("//")) { const at = join(root, src); return existsSync(at) ? new Uint8Array(readFileSync(at)) : null; }
      const m = await fetch(new URL(src, fleetUrl()!), { signal: AbortSignal.timeout(10000) }).catch(() => null);
      return m?.ok ? new Uint8Array(await m.arrayBuffer()) : null;
    };
    const mark = async (id: string, src: string | null, tag: string): Promise<string | null> => {
      if (!src) return null;
      const ext = (src.match(/\.(svg|png|webp|jpg)$/i)?.[1] ?? "svg").toLowerCase();
      const b = await bytes(src);
      if (!b) return null;
      const out = `fleet/${id}${tag}.${ext}`;
      writeFileSync(join(root, out), b);
      return `/${out}`;
    };
    const apps = [];
    for (const a of atlas.apps) {
      if (!a.site) continue;   // a project with no site yet (Home lists it; the pad is for going somewhere)
      apps.push({ id: a.id, name: a.name, site: a.site, logo: await mark(a.id, a.logo, ""), logoDark: await mark(a.id, a.logoDark, "-dark"),
        ground: a.theme?.ground ?? null, brand: a.theme?.brand ?? null, dark: a.theme?.dark ?? false });
    }
    apps.sort((x, y) => x.name.localeCompare(y.name, "en", { sensitivity: "base" }));
    // where the registry's list is now (lib/fleet): the atlas says, and the pages ask it at run time, so an app added
    // after this build still shows. Only an https address is taken; an atlas that says none (a check's stand-in) leaves
    // the pages with this list alone.
    const live = typeof atlas.live === "string" && /^https:\/\/[^/\s]+\/\S*$/.test(atlas.live) ? atlas.live : null;
    writeFileSync(join(root, "fleet.json"), JSON.stringify({ generated: atlas.generated, apps, ...(live ? { live } : {}) }, null, 1) + "\n");
    return { ok: true, line: `fleet.json: ${apps.length} apps, ${apps.filter((a) => a.logo).length} marks${own ? ", from this build's own data/apps.json" : ""}${live ? `; the live list at ${live}` : ""}` };
  } catch (e) { return { ok: false, line: `fleet.json: skipped (${String(e).slice(0, 80)})` }; }
}

// The app's words (lib/copy): src/copy/<lang>.json, English the source. A container that will not parse, or whose
// {slots} differ from English's for a key, fails (a translation that drops {n} breaks on the page); a key English
// lacks is said (a leftover). The rest is coverage, for drip translation: what each has of English.
type CopyFlat = Map<string, string>;
function flatCopy(o: unknown, into: CopyFlat = new Map(), at = ""): CopyFlat {
  if (o && typeof o === "object") for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    const key = at ? `${at}.${k}` : k;
    if (typeof v === "string") into.set(key, v);
    else if (v && typeof v === "object" && "other" in v && Object.keys(v).every((x) => ["zero", "one", "two", "few", "many", "other"].includes(x))) into.set(key, Object.values(v as Record<string, string>).join(" | "));
    else flatCopy(v, into, key);
  }
  return into;
}
const slots = (v: string) => [...new Set(v.match(/\{\w+\}/g) ?? [])].sort().join(",");
async function copyReport(): Promise<{ ok: boolean; lines: string[]; langs: { id: string; have: number; of: number; missing: string[] }[]; en: CopyFlat } | null> {
  if (!existsSync("src/copy")) return null;
  // the config's own words count as English source (src/lib/configWords): a translation may hold app.* keys
  const mod = await import(resolve("src/app.config.ts")) as Record<string, unknown>;
  const cfg = (mod.APP ?? Object.values(mod).find((v) => v && typeof v === "object" && "pages" in (v as object))) as Parameters<typeof configWords>[0] | undefined;
  const fromConfig = cfg ? configWords(cfg) : new Map<string, string>();
  const lines: string[] = []; let ok = true;
  const files = readdirSync("src/copy").filter((f) => /^[a-z]{2,3}(-[a-z0-9]+)*\.json$/i.test(f));
  const read = (f: string) => { try { return flatCopy(JSON.parse(readFileSync(`src/copy/${f}`, "utf8"))); } catch (e) { ok = false; lines.push(`FAIL src/copy/${f} does not parse: ${String(e).slice(0, 100)}`); return null; } };
  const en = files.includes("en.json") ? read("en.json") : null;
  if (!en) { lines.push("FAIL src/copy has no en.json, the source every other language falls back to"); return { ok: false, lines, langs: [], en: new Map() }; }
  for (const [k, v] of fromConfig) if (!en.has(k)) en.set(k, v);
  // the page files' own words too (the app language v0, src/gen/words.json): a key of theirs in another language is a
  // translation and not a leftover, one that is absent is missing, and its slots are held to the English's (QA-4)
  const fromPages = genWords(process.cwd());
  for (const [k, v] of fromPages) if (!en.has(k)) en.set(k, v);
  // a page's words are a pattern (lib/slots): "{{" and "}}" are braces of their own, not a slot's
  const slotsIn = (k: string, v: string) => (fromPages.has(k) ? slots(v.replace(/\{\{|\}\}/g, "")) : slots(v));
  const langs = [];
  for (const f of files.filter((x) => x !== "en.json")) {
    const c = read(f); if (!c) continue;
    const id = f.replace(/\.json$/, "");
    for (const [k, v] of c) {
      if (!en.has(k)) lines.push(`note ${id}: "${k}" is not in English (a leftover?)`);
      else if (slotsIn(k, v) !== slotsIn(k, en.get(k)!)) { ok = false; lines.push(`FAIL ${id}: "${k}" has slots ${slotsIn(k, v) || "none"}, English ${slotsIn(k, en.get(k)!) || "none"}`); }
    }
    const missing = [...en.keys()].filter((k) => !c.has(k));
    langs.push({ id, have: en.size - missing.length, of: en.size, missing });
  }
  lines.unshift(`en: ${en.size} keys, the source (${fromConfig.size} of them the config's own${fromPages.size ? `, ${[...fromPages.keys()].filter((k) => !fromConfig.has(k)).length} the page files'` : ""})` + (langs.length ? "; " + langs.map((l) => `${l.id}: ${l.have} of ${l.of} (${Math.round((l.have / Math.max(1, l.of)) * 100)}%)`).join(", ") : "; no other language yet"));
  return { ok, lines, langs, en };
}

// The sharing engine's chunk 4: every page's words in the copy files. app.yaml's `copy: strict` says the app keeps
// them all there; kit check then fails on a word written into a page (bin/inline.ts) and on a language that lacks an
// English key. Without it the words written into pages are only counted, in a note.
function copyStrict(): { strict: boolean; wrong: string | null } {
  if (!existsSync("app.yaml")) return { strict: false, wrong: null };
  const m = Bun.YAML.parse(readFileSync("app.yaml", "utf8")) as { copy?: unknown } | null;
  if (m?.copy === undefined) return { strict: false, wrong: null };
  return m.copy === "strict" ? { strict: true, wrong: null } : { strict: false, wrong: `app.yaml's copy is "strict" or left out, not ${JSON.stringify(m.copy)}` };
}
/** app.yaml's `data: strict` (the sharing engine's chunk 5): each page's data and default state declared in the page
 * table and held to the pages in Chrome. */
function dataStrict(): { strict: boolean; wrong: string | null } {
  if (!existsSync("app.yaml")) return { strict: false, wrong: null };
  const m = Bun.YAML.parse(readFileSync("app.yaml", "utf8")) as { data?: unknown } | null;
  if (m?.data === undefined) return { strict: false, wrong: null };
  return m.data === "strict" ? { strict: true, wrong: null } : { strict: false, wrong: `app.yaml's data is "strict" or left out, not ${JSON.stringify(m.data)}` };
}
/** The data step, for kit check (the built site) and kit live (the live one). Returns whether it passed. */
async function dataStep(origin: string, { pages, reads, site, sharing }: { pages: Declared[]; reads?: unknown; site: string; sharing?: unknown; private?: boolean }, live = false): Promise<boolean> {
  const ds = dataStrict();
  if (ds.wrong) { console.log(`FAIL ${ds.wrong}`); return false; }
  if (!ds.strict) {
    const n = pages.filter((p) => p.reads !== undefined || p.state !== undefined).length, w = writeups(pages).length;
    console.log(`note each page's data is not held (app.yaml data: strict holds it): ${n} of ${pages.length} pages declare their reads, ${w} a writeup`);
    if (live) return true;
    // The words each page shows are recorded for the agent page whatever data says, so every app's agent page carries its
    // pages' words (the sharing engine's E5). Each page is opened at its own address as the strict step opens it; what it
    // reads is not held, and a page that does not open is only said. The sharing step holds only what the app declared (a
    // template, a compute route), as it does under data: strict.
    console.log("\n== the words each page shows, for the agent page (each page opened; its reads are held only under data: strict)");
    const r = await pageData(origin, pages, reads).catch((e) => ({ ok: false, lines: [`note the pages could not be opened: ${String(e).slice(0, 160)}`], opened: [] }));
    if (!r.opened.length) { for (const l of r.lines) console.log(l.replace(/^FAIL /, "note ")); console.log("note no page opened, so no words are recorded: the agent page shows each page's title, blurb and links"); return true; }
    const sh = await sharingStep(origin, pages, sharing, r.opened).catch((e) => ({ ok: false, lines: [`FAIL the sharing step did not run: ${String(e).slice(0, 160)}`], words: null }));
    for (const l of sh.lines) console.log(l);
    if (sh.words) await writeWords(sh.words);
    return sh.ok;
  }
  console.log(`\n== each page's data declared, and its default state (app.yaml data: strict${live ? ", live" : ""})`);
  const r = await pageData(origin, pages, reads).catch((e) => ({ ok: false, lines: [`FAIL the data step did not run: ${String(e).slice(0, 160)}`], opened: [] }));
  for (const l of r.lines) console.log(l);
  if (r.ok) console.log(`OK   ${standard(pages).length} standard pages and ${writeups(pages).length} exhibits, as /seo.json gives them to the engine`);
  // the sharing engine's chunk 7: one address per exhibit (bin/canonical.ts). The build's own pages are dist's, which
  // kit live reads too: what was deployed is the checkout's last build
  console.log(`\n== one address per exhibit: each exhibit's file names its page as its canonical address${live ? " (live)" : ""}`);
  const raw = existsSync("dist") ? rawPages("dist") : [];
  if (!existsSync("dist")) console.log("note no dist/ here, so the build's other pages of their own are not read");
  const c = await canonicalStep(origin, site, pages, raw).catch((e) => ({ ok: false, lines: [`FAIL the canonical step did not run: ${String(e).slice(0, 160)}`] }));
  for (const l of c.lines) console.log(l);
  if (!c.lines.length) console.log("OK   no exhibits, and no other page of its own in the build");
  // the sharing engine's E1: every page opened by a vignette link as at its own address (bin/vignette.ts), the
  // engine's answer played by the check, so the engine is never asked and nothing is counted
  console.log(`\n== vignette links: each page opened by /vignette/<id> as at its own address and state${live ? " (live)" : ""}`);
  // Share kept to the page's own address (shortener: false, or no CDN): the app has no such links, so none is opened
  const c0 = (await configOf()) as { shortener?: string | false; services?: AppServices } | undefined;
  const shares = c0?.shortener !== false && (typeof c0?.shortener === "string" || !!servicesOf(c0).cdn);
  const v = !shares ? { ok: true, lines: ["OK   Share gives a page's own address here (no short link service), so there are no vignette links to open"] } : await vignetteStep(origin, pages, r.opened).catch((e) => ({ ok: false, lines: [`FAIL the vignette step did not run: ${String(e).slice(0, 160)}`] }));
  for (const l of v.lines) console.log(l);
  if (!v.lines.length) console.log("OK   no standard pages to open");
  // the sharing engine's E3 (bin/sharingcheck.ts): each page's words as it shows them, the card templates and agent
  // sections filled at the default state in every language, each compute route answering
  console.log(`\n== the agent page and the drawn card: each page's words, templates and compute routes${live ? " (live)" : ""}`);
  const sh = await sharingStep(origin, pages, sharing, r.opened).catch((e) => ({ ok: false, lines: [`FAIL the sharing step did not run: ${String(e).slice(0, 160)}`], words: null }));
  for (const l of sh.lines) console.log(l);
  // the words each page showed, for kit deploy to publish as /words.json: kit check's, for the commit checked
  if (!live && sh.words) await writeWords(sh.words);
  return r.ok && c.ok && v.ok && sh.ok;
}
/** out/words.json for the commit checked, for kit deploy to publish as /words.json */
async function writeWords(words: Record<string, string[]>): Promise<void> {
  const commit = (await $`git rev-parse --short HEAD`.text()).trim();
  mkdirSync("out", { recursive: true });
  writeFileSync("out/words.json", JSON.stringify({ commit, pages: words }) + "\n");
}
const COPY_FILE = /^[a-z]{2,3}(-[a-z0-9]+)*\.json$/i;
/** The app's kinds against every theme it offers (the kit's own and its extra), as lib/kinds.ts tests them: nothing
 *  when it names none. lib/theme.ts reads window when it loads, so a bare one stands in for the import (as its test does). */
async function kindsStep(): Promise<string[]> {
  const cfg = (await configOf()) as { kinds?: Record<string, unknown>; accents?: Record<string, unknown>; theme?: { extra?: Theme[] } } | undefined;
  const named = Object.keys(cfg?.accents ?? {}).length;
  const ap = accentProblems(cfg?.accents);
  const accents = named ? (ap.length ? ap.map((p) => `FAIL accent ${p.kind}: ${p.what}`) : [`OK   ${named} accent${named === 1 ? "" : "s"}, each ink at least 7:1 and accent 4.5:1 on its ground`]) : [];
  if (!cfg?.kinds || !Object.keys(cfg.kinds).length) return accents;
  const g = globalThis as { window?: unknown };
  const bare = !("window" in g);
  if (bare) g.window = { addEventListener() {} };
  const { BUILT_IN } = await import("../src/lib/theme").finally(() => { if (bare) delete g.window; });
  const themes = [...BUILT_IN, ...(cfg.theme?.extra ?? []).filter((t) => !BUILT_IN.some((b) => b.id === t.id))];
  const probs = kindProblems(cfg.kinds, themes);
  return [...(probs.length ? probs.map((p) => `FAIL kind ${p.kind}: ${p.what}`) : [`OK   ${Object.keys(cfg.kinds).length} kinds, each colour at least 3:1 on the panels and the page of all ${themes.length} themes of its darkness`]), ...accents];
}
async function configOf(): Promise<Parameters<typeof configWords>[0] | undefined> {
  const mod = await import(resolve("src/app.config.ts")) as Record<string, unknown>;
  return (mod.APP ?? Object.values(mod).find((v) => v && typeof v === "object" && "pages" in (v as object))) as Parameters<typeof configWords>[0] | undefined;
}
/** each language's words as they go out (bin/copyout.ts), or null for an app with no src/copy */
async function appCopy() {
  if (!existsSync("src/copy")) return null;
  const read = (d: string) => Object.fromEntries(readdirSync(d).filter((f) => COPY_FILE.test(f)).map((f) => [f.replace(/\.json$/, ""), JSON.parse(readFileSync(join(d, f), "utf8"))]));
  const files = read("src/copy");
  const cfg = await configOf();
  // the kit's own words under a page's `words`: the kit's src/copy, beside this file the keys each page showed when kit
  // check passed on this commit: the kit's go out with the app's
  const head = (await $`git rev-parse --short HEAD`.text().catch(() => "")).trim();
  // under a light check, the words the full check recorded on the commit it stood on (bin/light.ts)
  const rec = recordedWords(existsSync("out/words.json") ? readFileSync("out/words.json", "utf8") : null, head ? (await recordedCommit(head)).commit : head).pages ?? {};
  const prefixes = [...new Set(Object.values(rec).flat())];
  const kitDir = join(import.meta.dir, "../src/copy");
  return publishedCopy(files, cfg ? configWords(cfg) : new Map(), prefixes.some((p) => p.startsWith("kit.")) && existsSync(kitDir) ? read(kitDir) : {}, prefixes);
}
/** dist/copy/<lang>.json beside dist/seo.json, which names them (after every build, as the sitemap and the card are) */
/** The app's card templates and agent sections (the sharing engine's E3): sharing/<name>.svg and .html in
 *  the repo, written into dist/sharing/ after every build, where kit-cdn fetches them from the app's own host. Each
 *  one the config names must be there; nothing else goes out. */
async function sharingOut(): Promise<{ ok: boolean; line: string }> {
  const cfg = (await configOf()) as { sharing?: { method?: string; card?: string }; pages?: { path?: string; template?: unknown; agent?: unknown; ld?: unknown }[] } | undefined;
  const named: string[] = [];
  if (cfg?.sharing?.method === "template") named.push(`${cfg.sharing.card ?? "card"}.svg`);
  for (const p of cfg?.pages ?? []) {
    if (typeof p.template === "string") named.push(`${p.template}.svg`);
    if (typeof p.agent === "string") named.push(`${p.agent}.html`);
    if (typeof p.ld === "string") named.push(`${p.ld}.json`);   // the page's structured data
  }
  if (!existsSync("sharing")) return named.length ? { ok: false, line: `sharing: the config names ${named.join(", ")}, and there is no sharing/ folder` } : { ok: true, line: "sharing: no card templates (no sharing/)" };
  const files = readdirSync("sharing").filter((f) => /^[a-z0-9][a-z0-9-]{0,40}\.(svg|html|json)$/.test(f));
  const missing = [...new Set(named)].filter((f) => !files.includes(f));
  if (missing.length) return { ok: false, line: `sharing: the config names ${missing.join(", ")}, not in sharing/` };
  const big = files.filter((f) => statSync(join("sharing", f)).size > 400_000);
  if (big.length) return { ok: false, line: `sharing: ${big.join(", ")} over 400 KB (kit-cdn takes 512 KB filled)` };
  if (!existsSync("dist")) return { ok: false, line: "sharing: no dist/ to write them into" };
  mkdirSync("dist/sharing", { recursive: true });
  for (const f of files) writeFileSync(join("dist/sharing", f), readFileSync(join("sharing", f)));
  // the method goes out in /seo.json, which an app's own vite config writes with its pages alone
  let inSeo = "";
  if (cfg?.sharing && existsSync("dist/seo.json")) {
    const seo = JSON.parse(readFileSync("dist/seo.json", "utf8")) as Record<string, unknown>;
    seo.sharing = cfg.sharing;
    writeFileSync("dist/seo.json", JSON.stringify(seo));
    inSeo = `, the method (${cfg.sharing.method}) named in seo.json`;
  }
  return { ok: true, line: `sharing: ${files.map((f) => `/sharing/${f}`).join(", ") || "none"}${inSeo}` };
}
async function copyOut(): Promise<{ ok: boolean; line: string }> {
  const sh = await sharingOut().catch((e: unknown) => ({ ok: false, line: `sharing: not written (${String(e).slice(0, 120)})` }));
  const co = await copyOnly();
  const wo = await wordsOut().catch((e: unknown) => `words: not written (${String(e).slice(0, 120)})`);
  const so = await shellOut().catch((e: unknown) => ({ ok: false, line: `head: not written (${String(e).slice(0, 120)})` }));
  const ho = headsOut();
  return { ok: sh.ok && co.ok && so.ok && ho.ok, line: `${co.line}; ${sh.line}; ${wo}${so.line ? `; ${so.line}` : ""}${ho.line ? `; ${ho.line}` : ""}` };
}
/** The app's own head for the agent page (bin/shellhead.ts): the icons, the manifest, the sitemap, the
 *  viewport and the theme colour its built index.html and robots.txt declare, and its `website` words, named in
 *  /seo.json as `head`. A failure when `website` is not what it may be, or its logo is no file of the build. */
async function shellOut(): Promise<{ ok: boolean; line: string }> {
  if (!existsSync("dist/seo.json") || !existsSync("dist/index.html")) return { ok: true, line: "" };
  const seo = JSON.parse(readFileSync("dist/seo.json", "utf8")) as Record<string, unknown>;
  const cfg = (await configOf()) as { website?: unknown } | undefined;
  const r = shellHead(readFileSync("dist/index.html", "utf8"), existsSync("dist/robots.txt") ? readFileSync("dist/robots.txt", "utf8") : null, typeof seo.site === "string" ? seo.site : "", cfg?.website);
  if (r.wrong) return { ok: false, line: `head: ${r.wrong} (src/app.config.ts website)` };
  const logo = r.head.website?.logo;
  if (logo && !existsSync(join("dist", logo))) return { ok: false, line: `head: website.logo ${logo} is no file of the build (src/app.config.ts website)` };
  seo.head = r.head;
  writeFileSync("dist/seo.json", JSON.stringify(seo));
  return { ok: true, line: shellLine(r.head, r.left) };
}
/** dist/_heads/ (app.yaml nginx.heads): each fixed page of the table with its own head and a plain reading
 *  (bin/heads.ts), written after the copy files and /words.json, whose words it reads. Nothing when the app does not
 *  ask for it; a failure when it does and its index.html has no marks for the head or no empty #root. */
function headsOut(): { ok: boolean; line: string } {
  const m = existsSync("app.yaml") ? (Bun.YAML.parse(readFileSync("app.yaml", "utf8")) as { nginx?: { heads?: unknown } } | null) : null;
  if (m?.nginx?.heads !== true) return { ok: true, line: "" };
  if (!existsSync("dist/seo.json") || !existsSync("dist/index.html")) return { ok: false, line: "heads: no dist/seo.json or dist/index.html" };
  const seo = JSON.parse(readFileSync("dist/seo.json", "utf8")) as { site?: string; name?: string; pages?: HeadPage[] };
  const words = existsSync("dist/copy/en.json") ? (JSON.parse(readFileSync("dist/copy/en.json", "utf8")) as { words?: Record<string, unknown> }).words ?? {} : {};
  const shown = existsSync("dist/words.json") ? (JSON.parse(readFileSync("dist/words.json", "utf8")) as { pages?: Record<string, string[]> }).pages ?? {} : {};
  const site = (seo.site ?? "").replace(/\/$/, "");
  const logo = ["logo.svg", "logo.png"].find((f) => existsSync(join("dist", f)));
  // the app's own words to a search engine, as the agent page says them
  const website = (seo as { head?: { website?: Website } }).head?.website;
  const r = headFiles(readFileSync("dist/index.html", "utf8"), { site, name: seo.name ?? "", pages: seo.pages ?? [], words, shown, ...(website ? { website } : {}),
    cdn: (process.env.KIT_CDN ?? SERVICES.cdn)?.replace(/\/$/, "") ?? null, ...(logo ? { logo: `${site}/${logo}` } : {}) });
  if (r.wrong) return { ok: false, line: `heads: ${r.wrong} (app.yaml nginx.heads)` };
  rmSync("dist/_heads", { recursive: true, force: true });
  for (const [at, html] of Object.entries(r.files)) { mkdirSync(join("dist/_heads", at, ".."), { recursive: true }); writeFileSync(join("dist/_heads", at), html); }
  return { ok: true, line: `heads: ${Object.keys(r.files).length} pages' own heads and readings in dist/_heads/` };
}
/** /words.json: the words each page showed when kit check passed on this commit, named in /seo.json, for
 *  the agent page. Never a failure: without them the agent page shows a page's title, blurb and data alone. */
async function wordsOut(): Promise<string> {
  if (!existsSync("dist/seo.json")) return "words: no dist/seo.json";
  const head = (await $`git rev-parse --short HEAD`.text()).trim();
  const at = await recordedCommit(head);   // Under a light check, the full check's commit's (bin/light.ts)
  const r = recordedWords(existsSync("out/words.json") ? readFileSync("out/words.json", "utf8") : null, at.commit);
  if (!r.pages) return `words: none published (${r.why})`;
  writeFileSync("dist/words.json", JSON.stringify({ pages: r.pages }));
  const seo = JSON.parse(readFileSync("dist/seo.json", "utf8")) as Record<string, unknown>;
  seo.words = "/words.json";
  writeFileSync("dist/seo.json", JSON.stringify(seo));
  return `words: /words.json, ${Object.keys(r.pages).length} pages as kit check saw them on ${at.commit}${at.light ? `, the kit's pin under ${head} (the light check)` : ""}, named in seo.json`;
}
async function copyOnly(): Promise<{ ok: boolean; line: string }> {
  try {
    const pub = await appCopy();
    if (!pub) return { ok: true, line: "copy files: none (no src/copy)" };
    if (!existsSync("dist")) return { ok: false, line: "copy files: no dist/ to write them into" };
    mkdirSync("dist/copy", { recursive: true });
    for (const [l, c] of Object.entries(pub)) writeFileSync(`dist/copy/${l}.json`, JSON.stringify(c) + "\n");
    const langs = Object.keys(pub);
    let named = "";
    if (existsSync("dist/seo.json")) {
      const seo = JSON.parse(readFileSync("dist/seo.json", "utf8")) as Record<string, unknown>;
      seo.copy = Object.fromEntries(langs.map((l) => [l, `/copy/${l}.json`]));
      writeFileSync("dist/seo.json", JSON.stringify(seo));
      named = ", named in seo.json";
    }
    return { ok: true, line: `copy files: ${langs.map((l) => `/copy/${l}.json (${Object.keys(pub[l]!.words).length})`).join(", ")}${named}` };
  } catch (e) { return { ok: false, line: `copy files: not written (${String(e).slice(0, 120)})` }; }
}
/** every word written into a page: each .tsx file under src/ (tests left out), with the words found in it */
function pageWords(): { file: string; line: number; text: string }[] {
  const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.tsx$/.test(f) && !/\.test\.tsx$/.test(f) ? [p] : []; });
  if (!existsSync("src")) return [];
  return walk("src").sort().flatMap((file) => inlineWords(readFileSync(file, "utf8"), file).map((w) => ({ file, ...w })));
}

/** the app's own doors and the paths of its page table, for the page files to be held to (src/app.config.ts) */
async function appSide(): Promise<AppSide> {
  const file = resolve("src/app.config.ts");
  if (!existsSync(file)) return {};
  const mod = await import(file) as Record<string, { site?: string; doors?: { id?: string; pages?: { href?: string }[] }[]; pages?: { path?: string }[] } | undefined>;
  const app = mod.APP ?? Object.values(mod).find((v) => v && typeof v === "object" && "site" in v);
  return { doors: (app?.doors ?? []).map((d) => String(d.id)), behind: Object.fromEntries((app?.doors ?? []).map((d) => [String(d.id), (d.pages ?? []).map((p) => String(p.href))])), paths: (app?.pages ?? []).map((p) => String(p.path)) };
}

// what these write is served to people, so it is made readable whatever this shell's umask is; every command they
// start has it too (rsync, sudo mkdir, uv)
if (["deploy", "setup", "fleet", "card"].includes(cmd)) process.umask(0o022);

switch (cmd) {
  // the app language v0 (docs/app-language.md): page files to src/gen, or with --check the proof that src/gen is that
  case "glossary": {
    if (flag("--check")) {
      const g = glossaryStale(process.cwd());
      if (!g) { console.log("kit glossary: no glossary file (src/glossary.yaml, .yml or .json): nothing to check"); break; }
      for (const w of g.wrong) console.log(`FAIL ${w}`);
      if (!g.wrong.length) console.log(`OK   public/glossary.json is what kit glossary writes from ${g.file}: ${g.terms} term${g.terms === 1 ? "" : "s"}`);
      process.exitCode = g.wrong.length ? 1 : 0;
      break;
    }
    const r = writeGlossary(process.cwd(), args[0] ?? undefined);
    if (!r.file) { console.log("kit glossary: no glossary file (src/glossary.yaml, .yml or .json): nothing written"); break; }
    for (const p of r.problems) console.log(`kit glossary: ${p}`);
    if (r.problems.length) { process.exitCode = 1; break; }
    console.log(`kit glossary: ${r.file}, ${r.terms} term${r.terms === 1 ? "" : "s"}; ${r.out} ${r.written ? "written" : "as it was"}`);
    break;
  }
  case "gen": {
    if (flag("--check")) {
      const g = genStale(process.cwd(), await appSide().catch(() => ({})));
      if (!g) { console.log("kit gen: no page files (src/pages/*.page.yaml) and no src/gen: nothing to check"); break; }
      for (const w of g.wrong) console.log(`FAIL ${w}`);
      if (!g.wrong.length) console.log(`OK   src/gen is what kit gen writes: ${g.pages} page file${g.pages === 1 ? "" : "s"}, ${g.files} files`);
      process.exitCode = g.wrong.length ? 1 : 0;
      break;
    }
    try {
      const r = writeGen(process.cwd());
      if (!r.pages && !r.written.length && !r.same && !r.removed.length) { console.log("kit gen: no page files (src/pages/*.page.yaml): nothing written"); break; }
      console.log(`kit gen: ${r.pages} page file${r.pages === 1 ? "" : "s"}; ${r.written.length} written${r.written.length ? ` (${r.written.join(", ")})` : ""}, ${r.same} as they were${r.removed.length ? `, ${r.removed.length} removed (${r.removed.join(", ")})` : ""}`);
      // what is written is held to the app's own config at once: a door the app lacks, a path its page table has already
      const side = genStale(process.cwd(), await appSide().catch(() => ({})));
      for (const w of side?.wrong ?? []) console.log(`kit gen: ${w}`);
      if (side?.wrong.length) process.exitCode = 1;
    } catch (e) {
      if (!(e instanceof PageFault)) throw e;
      console.log(`kit gen: ${e.message}`);
      process.exitCode = 1;
    }
    break;
  }
  // the widget index (bin/pick.ts): a table lookup, so it reads nothing of the app it is run in
  case "pick": {
    const r = pickMain(args);
    process.stdout.write(r.out);
    process.exitCode = r.code;
    break;
  }
  // the station card by itself: for an app whose deploy builds and publishes its own way and so never runs kit deploy's
  // card step; run after the build, before the copy to the web root. The copy files, the sharing files and /words.json
  // too, as kit deploy writes them, so the agent page of an app with its own deploy has its words (not the sitemap or
  // robots.txt: those stay the app's deploy's to write)
  case "card": {
    if (!existsSync("dist")) die("no dist/ here: build first, then kit card");
    const co = await copyOut();
    if (!co.ok) die(co.line);
    console.log(co.line);
    const c = await card();
    if (!c.ok) die(c.line);
    console.log(c.line);
    openModes("dist");   // the app's own copy to its web root keeps the build's modes
    break;
  }
  // the app's words and how far each language has come: kit copy; kit copy --missing es lists what is left
  case "copy": {
    // An app's translations carried to its page files' words, where the English is the same (bin/copycarry)
    if (flag("--carry")) { const c = carryMain(process.cwd(), flag("--write")); for (const l of c.lines) console.log(l); if (!c.ok) process.exit(1); break; }
    const r = await copyReport();
    if (!r) { console.log("no src/copy here: the app's words are not in containers yet (lib/copy)"); break; }
    for (const l of r.lines) console.log(l);
    const want = opt("--missing")[0];
    if (want) { const l = r.langs.find((x) => x.id === want); if (!l) die(`no src/copy/${want}.json`); for (const k of l.missing) console.log(`${k}\t${r.en.get(k)}`); }
    if (!r.ok) process.exit(1);
    break;
  }
  case "serve": {
    const port = Number(opt("--port")[0] ?? 0) || await freePort();
    const { proxies, host } = await proxiesFor();
    serve(args[0] ?? "dist", port, proxies, host, "https", "127.0.0.1", "serve");
    console.log(`serving ${args[0] ?? "dist"} at http://127.0.0.1:${port}${proxies.map((p) => `\n  ${p.label}`).join("")}`);
    break;
  }
  case "check": {
    process.env.KIT_NO_HOSTS = "1";   // no Chrome of this run reaches a production host (bin/hosts.ts, chunk 5)
    // said before the minutes of typecheck, tests and build, not after them
    { const no = chromeMissing(); if (no) die(`check: ${no}`); }
    if (!FLEET_SAID && SERVICES.fleet) process.env.KIT_FLEET = fleetStandIn().url;   // nor does the build: the fleet's list is a stand-in's
    if (SERVICES.cdn) cdnStandIn();   // The kit's pin past a full check (bin/light.ts)
    // v0.3.301: --steps a,b runs the app's check for those steps of its check-site alone (the script reads
    // KIT_CHECK_STEPS; "none" runs none), after the same typecheck, lint and build. It is the fast lane's look at a built
    // app: it does not walk every page for outside loads, boot first or the pages' data, and it does not write
    // out/check-ok, so nothing may be deployed on it.
    const steps = opt("--steps")[0];
    const port = await freePort();
    const origin = `http://127.0.0.1:${port}`;
    const info = await appInfo();
    let fails = 0;
    const manifest = manifestProblems(info);
    // the app language v0 (docs/app-language.md): src/gen is exactly what kit gen writes from the page files, never
    // stale and never edited by hand. An app with no page files and no src/gen has no such step.
    {
      const g = genStale(process.cwd(), await appSide().catch(() => ({})));
      if (g) {
        console.log("\n== the app's page files: src/gen is what kit gen writes from src/pages");
        for (const w of g.wrong) console.log(`FAIL ${w}`);
        if (!g.wrong.length) console.log(`OK   ${g.pages} page file${g.pages === 1 ? "" : "s"}, ${g.files} generated files, each as kit gen writes it`);
        fails += g.wrong.length;
        // A widget the index ranks below another for what the page file says it shows is a note, never a failure; bin/pick.ts
        // says which widgets it can read
        let n: { notes: string[]; read: number };
        try { n = pickNotes(process.cwd()); } catch (e) { n = { notes: [`note kit pick: the page files could not be read for the note (${String(e).slice(0, 160)})`], read: 0 }; }
        for (const l of n.notes) console.log(l);
        if (!n.notes.length) console.log(`OK   kit pick: no widget in the page files is ranked below another for what it shows (${n.read} read: two-column Tables, choosers whose choices are written out, Stats)`);
      }
    }
    // the glossary helper (docs/glossary.md): an app with a glossary file has it whole, and the page's copy of it is what
    // kit glossary writes. An app with no glossary file has no such step.
    {
      const g = glossaryStale(process.cwd());
      if (g) {
        console.log(`\n== the app's glossary: ${g.file} is whole, and public/glossary.json is what kit glossary writes from it`);
        for (const w of g.wrong) console.log(`FAIL ${w}`);
        if (!g.wrong.length) console.log(`OK   ${g.terms} term${g.terms === 1 ? "" : "s"}, each with its definition and no spelling that is two terms'`);
        fails += g.wrong.length;
      }
    }
    if (!manifest) console.log("\n== manifest: SKIPPED, no app.yaml (the kit's rule is to have one)");
    else { console.log(`\n== manifest: app.yaml (${manifest.id})`); for (const w of manifest.wrong) console.log(`FAIL ${w}`); fails += +(manifest.wrong.length > 0); }
    // the app's kinds (lib/kinds.ts): each colour 3:1 on the panels and the page of every theme of its darkness
    {
      const k = await kindsStep().catch((e: unknown) => [`FAIL the app's kinds could not be read (${String(e).slice(0, 160)})`]);
      if (k.length) { console.log("\n== the app's kinds and accents: each one's colour on every theme, each accent on its ground"); for (const l of k) console.log(l); fails += k.filter((l) => l.startsWith("FAIL")).length ? 1 : 0; }
    }
    const words = await copyReport();
    if (words) { console.log("\n== the app's words: src/copy"); for (const l of words.lines) console.log(l.startsWith("FAIL") || l.startsWith("note") ? l : `OK   ${l}`); fails += +!words.ok; }
    // chunk 4: the words written into pages, and with copy: strict every language holding every English key
    {
      const cs = copyStrict(), inline = pageWords();
      if (cs.wrong) { console.log(`FAIL ${cs.wrong}`); fails++; }
      const files = [...new Set(inline.map((w) => w.file))];
      if (cs.strict) {
        console.log("\n== every page's words in the copy files (app.yaml copy: strict)");
        if (!existsSync("src/copy")) { console.log("FAIL copy: strict, and no src/copy"); fails++; }
        for (const w of inline.slice(0, 40)) console.log(`FAIL ${w.file}:${w.line} written into the page: "${w.text}" (a key in src/copy, or translate="no" for a name)`);
        if (inline.length > 40) console.log(`FAIL and ${inline.length - 40} more`);
        if (!inline.length) console.log("OK   no words written into a page (every .tsx under src/)");
        fails += +(inline.length > 0);
        const pub = await appCopy().catch(() => null);
        for (const m of pub ? missingKeys(pub) : []) { console.log(`FAIL ${m.lang} lacks ${m.missing.length} English key${m.missing.length === 1 ? "" : "s"}: ${m.missing.slice(0, 6).join(", ")}${m.missing.length > 6 ? ", ..." : ""}`); fails++; }
        if (pub && !missingKeys(pub).length) console.log(`OK   ${Object.keys(pub).filter((l) => !l.includes("-")).join(", ")} hold the same keys`);
      } else if (inline.length) {
        console.log(`note ${inline.length} word${inline.length === 1 ? "" : "s"} written into pages, in ${files.length} file${files.length === 1 ? "" : "s"} (${files.slice(0, 4).join(", ")}${files.length > 4 ? ", ..." : ""}); app.yaml copy: strict fails on them`);
      }
    }
    const { proxies, host } = await proxiesFor();
    if (existsSync("scripts/data.sh")) fails += +!(await step("data", data));
    // an app without a typecheck or lint script is told so, not failed: the kit's rule is that it should have both
    const scripts = (JSON.parse(readFileSync("package.json", "utf8")) as { scripts?: Record<string, string> }).scripts ?? {};
    for (const [name, label] of [["typecheck", "typecheck"], ["lint", "lint, zero warnings"]] as const) {
      if (scripts[name]) fails += +!(await step(label, () => $`bun run ${name}`));
      else console.log(`\n== ${label}: SKIPPED, package.json has no "${name}" script (the kit's rule is to have one)`);
    }
    // What is known about the dependencies, measured and said, never failed
    {
      console.log("\n== dependencies: bun audit");
      const out = await $`bun audit --json`.quiet().nothrow();
      try {
        const deps = (JSON.parse(readFileSync("package.json", "utf8")) as { dependencies?: Record<string, string> }).dependencies ?? {};
        const r = auditSummary(JSON.parse(out.stdout.toString() || "{}"), deps);
        console.log(r.line);
        for (const n of r.notes) console.log(n);
      } catch { console.log("note bun audit did not answer (offline?): nothing measured"); }
    }
    fails += +!(await step("build", () => $`bun run build`.quiet()));
    console.log(findable(info.private));
    { const co = await copyOut(); console.log(co.ok ? co.line : `FAIL ${co.line}`); fails += +!co.ok; }
    const c = await card();
    console.log(c.ok ? c.line : `FAIL ${c.line}`);
    fails += +!c.ok;
    const srv = serve("dist", port, proxies, host);
    fails += +!(await step(`the site in Chrome (${origin})`,
      () => siteStep(origin, { ...process.env, KIT_CHECK_STEPS: steps ?? "" })));
    if (steps) console.log(`\n== the steps ${steps} alone: outside loads and the pages' data are the whole check's (kit check, with no --steps)`);
    // Nothing loaded from a host we do not run
    if (!steps) {
      console.log("\n== outside loads: every page, nothing from a host we do not run");
      console.log(pagesLine(info));
      const o = await outsideLoads(origin, info.paths, [...ALWAYS, ...declaredOrigins()], cspPolicy(declaredOrigins(), null)).catch((e) => ({ ok: false, lines: [`FAIL the outside-loads step did not run: ${String(e).slice(0, 160)}`] }));
      for (const l of o.lines) console.log(l);
      fails += +!o.ok;
    }
    // the sharing engine's chunk 5: each page's data and default state, as declared (bin/pagedata.ts)
    if (!steps) fails += +!(await dataStep(origin, info));
    srv.stop(true);
    if (fails) { await $`rm -f out/check-ok`; die(`check: ${fails} FAILED`); }
    mkdirSync("out", { recursive: true });
    const head = (await $`git rev-parse --short HEAD`.text()).trim();
    // a pass of some steps is not a pass of the check: out/check-ok is left as it was, and a deploy still wants the whole
    if (steps) { console.log(`\nALL OK (${head}; the steps ${steps} alone, not the whole check)`); break; }
    writeFileSync("out/check-ok", head + "\n");
    console.log(`\nALL OK (${head})`);
    break;
  }
  case "plan": {
    const width = Number(opt("--width")[0] ?? 640), theme = opt("--theme")[0] ?? "paper", outFile = opt("--out")[0];
    const file = args[0] ?? die("kit plan <file.ts|file.json> [--width N] [--theme paper|night] [--out plan.svg]");
    if (theme !== "paper" && theme !== "night") die(`--theme is paper or night, not ${theme}`);
    const mod = await import(resolve(file)) as { default?: Plan; PLAN?: Plan; plan?: Plan };
    const plan = mod.default ?? mod.PLAN ?? mod.plan;
    if (!plan || !Array.isArray(plan.steps)) die(`${file} exports no plan (default, PLAN or plan: { title, steps })`);
    const svg = renderPlan(plan, { width, theme });
    if (outFile) { writeFileSync(outFile, svg); console.log(`wrote ${outFile} (${plan.steps.length} steps, ${width}px, ${theme})`); }
    else process.stdout.write(svg);
    break;
  }
  case "commit": {
    const { commit } = await import("./commit");
    const messageFile = opt("-F")[0], message = opt("-m")[0], recheck = flag("--recheck");
    await commit({ message, messageFile, paths: args.filter((x) => x !== "--"), recheck });
    break;
  }
  default:
    die(`kit ${cmd} is in bin/usage.ts and does nothing here`);   // the two are held to each other
}
