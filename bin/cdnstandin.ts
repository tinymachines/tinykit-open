// The kit's CDN as a check's browser finds it (chunk 5): every page reads boot first's off switch from it after a
// mount, and no Chrome of kit check reaches a production host. So the name leads to a server of the check's own, on
// loopback, with a certificate made for the run: the browser trusts that one key and nothing else
// (--ignore-certificate-errors-spki-list). It says what the CDN says: boot first on, and 404 to a file it has not.
//
// And to a page of a check what the CDN's API says to one. A page shares its address on the app's own site, and the
// CDN makes that page's vignette (201) or its short links: here one made-up vignette, kept nowhere, and one small
// picture for its card. An address that is no app's (a loopback one) is refused as the CDN refuses it (422, "Only a
// page of an app on the kit can be shared this way."), and a vignette never made is not there (404), each with the
// headers a page needs to read the refusal, and answers the browser's question before a POST (204). Until this the
// stand-in said 404 to that question, the browser logged it as an error of the page, and the check of every app that
// counts a page's errors and offers Share failed there (games), where it had passed against the CDN itself.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { SERVICES } from "../src/services.js";

/** the kit's CDN's host, or null in a copy of the kit that has none (src/services.js) */
export const CDN_HOST = SERVICES.cdn ? new URL(SERVICES.cdn).host : null;
/** the one vignette the stand-in makes of any app's page, and each channel's tag on its link */
export const STAND_IN = "kcstandin1";
const TAGS: Record<string, string> = { link: "", copy: "/c", qr: "/q", native: "/n", messages: "/m", email: "/e", social: "/s" };
const loopback = (host: string) => host === "localhost" || host.endsWith(".localhost") || host === "127.0.0.1" || host === "[::1]";
/** one grey pixel, a PNG: what the stand-in shows for any card */
const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mM8Uw8AAh8BTvmbGgUAAAAASUVORK5CYII="), (c) => c.charCodeAt(0));

/** Starts it, and says where it is and its key's hash in the environment, for every Chrome of the run (bin/hosts.ts). */
export function cdnStandIn(): { stop(): void; asked: string[] } {
  const d = mkdtempSync(join(tmpdir(), "kit-cdn-")), key = join(d, "key.pem"), cert = join(d, "cert.pem");
  const ssl = (cmd: string) => {
    const r = Bun.spawnSync(["bash", "-o", "pipefail", "-c", cmd], { stderr: "pipe" });
    if (r.exitCode) throw new Error(`openssl, for the check's stand-in of ${CDN_HOST}: ${r.stderr.toString().slice(-200)}`);
    return r.stdout.toString().trim();
  };
  ssl(`openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -keyout ${key} -out ${cert} -days 2 -subj /CN=${CDN_HOST} -addext subjectAltName=DNS:${CDN_HOST}`);
  const spki = ssl(`openssl x509 -in ${cert} -pubkey -noout | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | openssl base64`);
  const asked: string[] = [], cors = { "access-control-allow-origin": "*", "cross-origin-resource-policy": "cross-origin", "cache-control": "no-cache" };
  const s = Bun.serve({ port: 0, hostname: "127.0.0.1", tls: { key: readFileSync(key), cert: readFileSync(cert) }, async fetch(req) {
    const u = new URL(req.url);
    asked.push(`${req.method} ${u.pathname}`);
    if (u.pathname.startsWith("/api/")) {
      // as kit-cdn answers a page of another origin: the origin named back, never a wildcard beside what was asked
      const from = { "access-control-allow-origin": req.headers.get("origin") ?? "*", vary: "Origin", "cache-control": "no-store" };
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...from, "access-control-allow-methods": req.headers.get("access-control-request-method") ?? "POST",
        "access-control-allow-headers": req.headers.get("access-control-request-headers") ?? "content-type", "access-control-max-age": "86400" } });
      const no = (status: number, detail: string) => new Response(JSON.stringify({ detail }), { status, headers: { ...from, "content-type": "application/json" } });
      if (req.method === "POST" && (u.pathname === "/api/v1/share" || u.pathname === "/api/v1/vignettes")) {
        // a page shares its address on the app's own site (lib/share sharedAddress), whatever address the check opened it at,
        // and the CDN makes that page's vignette, or its short links: so does this, of one made-up vignette that is kept
        // nowhere (refused, each logged a 422 as an error of its page)
        const b = await req.json().catch(() => null) as { url?: unknown; channels?: unknown } | null;
        let page: URL | null = null;
        try { page = new URL(typeof b?.url === "string" ? b.url : ""); } catch { /* no address: refused */ }
        if (!page || loopback(page.hostname)) return no(422, "Only a page of an app on the kit can be shared this way.");
        const picture = `https://${CDN_HOST}/api/v1/card?url=${encodeURIComponent(page.href)}`, words = { title: "", blurb: "", app: page.hostname, picture };
        if (u.pathname === "/api/v1/vignettes") return new Response(JSON.stringify({ id: STAND_IN, link: `${page.origin}/vignette/${STAND_IN}`,
          links: Object.fromEntries(Object.entries(TAGS).map(([c, t]) => [c, `${page.origin}/vignette/${STAND_IN}${t}`])), ...words }), { status: 201, headers: { ...from, "content-type": "application/json" } });
        const want = Array.isArray(b?.channels) ? b.channels.filter((c): c is string => typeof c === "string" && c in TAGS) : [];
        return new Response(JSON.stringify({ links: Object.fromEntries((want.length ? want : ["link"]).map((c) => [c, `https://${CDN_HOST}/s/${STAND_IN}`])), ...words }), { headers: { ...from, "content-type": "application/json" } });
      }
      // a card: drawn for a page of an app (here one small picture stands for every card: a check that answers a page's
      // vignette itself names the app's own card, and the panel then shows it; links, tinykit), refused to a check's own page
      if (req.method === "GET" && u.pathname === "/api/v1/card") {
        let host = "";
        try { host = new URL(u.searchParams.get("url") ?? "").hostname; } catch { /* no address: refused */ }
        if (!host || loopback(host)) return no(422, "Only a page of an app on the kit can be shared this way.");
        return new Response(PNG, { headers: { "access-control-allow-origin": "*", "cross-origin-resource-policy": "cross-origin", "content-type": "image/png", "cache-control": "no-store", "x-kit-method": "stand-in" } });
      }
      if (req.method === "GET" && /^\/api\/v1\/vignettes\/[^/]+$/.test(u.pathname)) return no(404, "No such vignette on this site.");
      return no(404, "Not Found");
    }
    return u.pathname === "/boot.json" ? new Response('{"first": true}\n', { headers: { ...cors, "content-type": "application/json" } }) : new Response("Not on the CDN.\n", { status: 404, headers: cors });
  } });
  s.unref();   // it does not hold the check open
  rmSync(d, { recursive: true, force: true });
  process.env.KIT_CHECK_CDN = `127.0.0.1:${s.port} ${spki}`;
  return { asked, stop() { s.stop(true); delete process.env.KIT_CHECK_CDN; } };
}
