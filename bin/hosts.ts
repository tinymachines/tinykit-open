// The check's browser reaches nothing but this machine (a name with a dot at its end, a domain nobody listed). Every
// name resolves to nothing, whoever's it is, but loopback and the check's own stand-ins, which holds for every way
// out of a page: fetches, sockets, streams, workers, beacons. A check that depends on a live site can fail for
// someone else's reason.
//
//   args: ["--no-sandbox", hostRules()]        a browser the kit launches itself
//   bun run --preload bin/nohosts.ts scripts/check-site.ts  an app's own script: every browser it launches (bin/nohosts.ts)

import { CDN_HOST } from "./cdnstandin";

export function hostRules(): string {
  // the kit's CDN leads to the check's own stand-in where one runs (bin/cdnstandin.ts): the first rule that matches wins
  const cdn = standIn();
  return "--host-resolver-rules=" + [...(cdn && CDN_HOST ? [`MAP ${CDN_HOST} ${cdn.at}`] : []), "MAP * ~NOTFOUND", "EXCLUDE localhost", "EXCLUDE *.localhost", "EXCLUDE 127.0.0.1", "EXCLUDE [::1]"].join(", ");
}
const standIn = () => { const [at, spki] = (process.env.KIT_CHECK_CDN ?? "").split(" "); return at && spki ? { at, spki } : null; };
/** The one key a check's Chrome trusts without an authority: the stand-in's. */
const trust = (): string[] => { const c = standIn(); return c ? [`--ignore-certificate-errors-spki-list=${c.spki}`] : []; };
/** Every argument a browser of the check is launched with for this. */
export const hostArgs = (): string[] => [hostRules(), ...trust(), NO_UDP, NO_PROXY];
/** And no proxy: a browser that took one from the environment (HTTPS_PROXY) would hand it every name, past the rules. */
const NO_PROXY = "--no-proxy-server";
/** WebRTC looks a name up by a way of its own, and sends to it: no UDP past a proxy there is none of. */
const NO_UDP = "--webrtc-ip-handling-policy=disable_non_proxied_udp";

/** A launch's own arguments with the rules added: Chrome takes the last of two rule lists, so one it already has is joined. */
export function withRules(args: string[] = []): string[] {
  const own = args.filter((a) => a.startsWith("--host-resolver-rules=")).map((a) => a.slice("--host-resolver-rules=".length));
  return [...args.filter((a) => !a.startsWith("--host-resolver-rules=")), [hostRules(), ...own].join(", "), ...trust(), NO_UDP, NO_PROXY];
}

/** The rules, in a run of kit check (it sets KIT_NO_HOSTS); nothing in kit live, which must reach the site. */
export const checkHosts = (): string[] => (process.env.KIT_NO_HOSTS === "1" ? hostArgs() : []);
