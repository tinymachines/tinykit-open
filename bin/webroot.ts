// The web root as the web server's user finds it. On 24 and 25 December 2026 three private apps were deployed from a
// shell whose umask was 077: rsync kept the build's modes, so index.html, sw.js and assets/ were 600 and 700 and
// nginx could not open them. A person signed in got an error in place of the page, and kit live, which reads a
// private site signed out, passed. So a deploy sets the modes itself, and a deploy and kit live both read the folder
// here, by its modes, as nginx's user would.
import { chmodSync, existsSync, readdirSync, readFileSync, realpathSync, statSync, type Stats } from "node:fs";
import { dirname, join } from "node:path";

/** what rsync gives every folder and file it publishes, whatever the build's are */
export const MODES = "--chmod=D755,F644";
/** where the sites are: /var/www, or a test's own folder */
export const wwwFolder = () => process.env.KIT_WWW ?? "/var/www";

export interface Who { name: string; uid: number; gids: number[] }

/** nginx's user, from its `user` line, with the groups it is in; www-data where there is no such line, and null where
 *  this machine has no such user (it is not the host). */
export function webUser(read: (f: string) => string | null = (f) => { try { return readFileSync(f, "utf8"); } catch { return null; } }): Who | null {
  const m = (read("/etc/nginx/nginx.conf") ?? "").match(/^\s*user\s+([\w.-]+)(?:\s+([\w.-]+))?\s*;/m), name = m?.[1] ?? "www-data";
  const row = (read("/etc/passwd") ?? "").split("\n").map((l) => l.split(":")).find((r) => r[0] === name);
  if (!row) return null;
  const groups = (read("/etc/group") ?? "").split("\n").map((l) => l.split(":")).filter((r) => r.length >= 4);
  const own = m?.[2] ? groups.find((g) => g[0] === m[2])?.[2] : row[3];
  return { name, uid: Number(row[2]), gids: [...new Set([Number(own ?? row[3]), ...groups.filter((g) => g[3]!.split(",").includes(name)).map((g) => Number(g[2]))])] };
}

/** Whether these modes give `who` all of `want` (4 read, 1 enter): the owner's bits for the owner, a group's for its
 *  members, the rest for anyone else, as the system reads them; root always may. */
export function may(st: Pick<Stats, "mode" | "uid" | "gid">, who: Who, want: number): boolean {
  if (who.uid === 0) return true;
  const bits = st.uid === who.uid ? st.mode >> 6 : who.gids.includes(st.gid) ? st.mode >> 3 : st.mode;
  return (bits & want) === want;
}

const oct = (st: Stats) => (st.mode & 0o777).toString(8);

/** Everything in the folder `who` cannot read, and any folder above it they cannot enter: the path (from the root) and
 *  its mode, the entry files first. A link is read for what it leads to; one that leads nowhere is not counted. */
export function unreadable(root: string, who: Who): { bad: { path: string; mode: string }[]; files: number } {
  const bad: { path: string; mode: string }[] = [];
  let files = 0;
  const top = realpathSync(root);
  for (let d = dirname(top); ; d = dirname(d)) { const st = statSync(d); if (!may(st, who, 1)) bad.push({ path: d, mode: oct(st) }); if (d === dirname(d)) break; }
  const seen = new Set<string>();
  const walk = (dir: string, at: string) => {
    const real = realpathSync(dir);
    if (seen.has(real)) return;
    seen.add(real);
    const st = statSync(dir);
    if (!may(st, who, 1) || !may(st, who, 4)) bad.push({ path: at || "/", mode: oct(st) });
    let names: string[];
    try { names = readdirSync(dir).sort(); } catch { return; }   // this user cannot list it: its owner is someone else
    for (const n of names) {
      const p = join(dir, n), rel = `${at}/${n}`;
      let s: Stats;
      try { s = statSync(p); } catch { continue; }   // a link that leads nowhere, or a folder this user cannot enter (named above)
      if (s.isDirectory()) { walk(p, rel); continue; }
      files++;
      if (!may(s, who, 4)) bad.push({ path: rel, mode: oct(s) });
    }
  };
  walk(top, "");
  const entry = (p: string) => ["/index.html", "/sw.js", "/manifest.webmanifest"].indexOf(p) >>> 0;
  return { bad: bad.sort((a, b) => entry(a.path) - entry(b.path)), files };
}

/** The folder nginx serves a host from: <www>/<host> when it has the page, else the one of its file's own `root` lines
 * that has; null when there is none here. */
export function webRoot(host: string, conf: string | null, www = wwwFolder()): string | null {
  const named = [...(conf ?? "").matchAll(/^\s*root\s+"?([^";]+)"?\s*;/gm)].map((m) => m[1]!.trim());
  return [join(www, host), ...named].find((d) => existsSync(join(d, "index.html"))) ?? null;
}

/** What a deploy and kit live say of the web root: every file in it readable by nginx's user, or which are not. ok is
 *  null when it cannot be told here (the folder, or nginx's user, is not on this machine). */
export function rootVerdict(root: string | null, who: Who | null): { ok: boolean | null; line: string } {
  if (!root) return { ok: null, line: "note the web root is not on this machine (or has no index.html): whether nginx can read it was not looked at" };
  if (!who) return { ok: null, line: `note this machine has no nginx user: whether it can read ${root} was not looked at` };
  const { bad, files } = unreadable(root, who);
  if (!bad.length) return { ok: true, line: `OK   nginx's user (${who.name}) can read all ${files} files in ${root}` };
  const more = bad.length > 6 ? ` and ${bad.length - 6} more` : "";
  return { ok: false, line: `FAIL nginx's user (${who.name}) cannot read ${bad.length} of what is in ${root}, so a visitor gets an error in place of the page: ${bad.slice(0, 6).map((b) => `${b.path} (${b.mode})`).join(", ")}${more}. A deploy with this kit sets the modes (folders 755, files 644)` };
}

/** A build made readable where it is, for an app that copies it to its web root its own way (kit card): folders 755,
 *  files 644. Links are left as they are. */
export function openModes(dir: string): void {
  chmodSync(dir, 0o755);
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) openModes(p);
    else if (e.isFile()) chmodSync(p, 0o644);
  }
}
