// The page's Content-Security-Policy. bin/outside.ts fails the check on a load
// from a host we do not run, on the pages the check opens. This is the same rule said to the browser, so it holds on
// what only a reader's taps reach: the page may load from its own host, the kit's CDN, and the hosts app.yaml names
// under `origins:`. An app on the mesh names its host there: its socket is to the gateway on that
// host.
//
// Report only for now: the browser loads everything as before and posts what it would have refused to
// /api/v1/auth/csp (`python -m accounts csp` lists them). `kit csp` prints the header; `kit csp --install` puts it in
// the live nginx file, on the page itself (location = /index.html);
// `kit serve` sends it under kit check, where a violation fails the check. Enforcing is a later step: the header's
// name loses "-Report-Only" once the reports have stayed empty.
//
// The policy is about hosts, not about inline code: index.html paints the theme from an inline script before first
// paint, and React writes inline styles, so both stay allowed ('unsafe-inline'). wasm may compile, workers may come
// from a blob (maplibre).
import { ALWAYS } from "./outside";

export const CSP_HEADER = "Content-Security-Policy-Report-Only";
export const CSP_REPORT = "/api/v1/auth/csp";

/** The policy for an app whose app.yaml allows these hosts (declaredOrigins()). report: where the browser posts.
 *  also: whole sources added as they are, for a local run (kit check's own account service, where the mesh's gateway
 * is ws://127.0.0.1:<port>); never used for a live header. */
export function cspPolicy(origins: string[], report: string | null = CSP_REPORT, also: string[] = []): string {
  const cdn = ALWAYS.map((h) => `https://${h}`).join(" ");
  const hosts = [...new Set([...ALWAYS, ...origins])];
  const https = hosts.map((h) => `https://${h}`).join(" ");
  const wss = hosts.map((h) => `wss://${h}`).join(" ");   // an https source does not cover wss
  // The hosts are said once, in default-src, which pictures, sound, fetches, sockets and frames fall back to (said in
  // every directive, World's 22 framed hosts made a header nginx refuses, over 4 KB in one value). Code, styles and
  // fonts are narrower: our own host and the CDN, never an app's data service.
  const d = [
    `default-src 'self' data: blob: ${https} ${wss}${also.length ? " " + also.join(" ") : ""}`,
    `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob: ${cdn}`,
    `style-src 'self' 'unsafe-inline' ${cdn}`,
    `font-src 'self' data: ${cdn}`,
    `worker-src 'self' blob:`,
    `object-src 'none'`,
    `base-uri 'self'`,
  ];
  if (report) d.push(`report-uri ${report}`);
  return d.join("; ");
}

/** The nginx line, for the page's own location. */
export const cspLine = (origins: string[]): string => `add_header ${CSP_HEADER} "${cspPolicy(origins)}" always;`;

/** The policy a build served by the kit sends. `kit serve` sends the live one, the report address included,
 * so kit live against a served build reads what nginx sends (APEX: its policy line failed locally and passed
 *  behind nginx). kit check's own server leaves the address out, since a check's violations are read in the page
 *  (bin/outside.ts), and adds the run's own sources (the mesh's gateway on its own account service). */
export const servedPolicy = (origins: string[], by: "serve" | "check", local: string[] = []): string =>
  by === "serve" ? cspPolicy(origins) : cspPolicy(origins, null, local);
