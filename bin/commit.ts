// "checking and pushing are done in one
// shot"): the named paths committed, the project's own check run on that commit, and the push only when the check
// ends ALL OK. It stops at the first failure, so nothing that fails its checks is pushed.
//
//   kit commit (-m MSG | -F FILE) [--] PATH...
//
// - Only the named paths are staged. A path may be a file or a folder; the top of the repo is refused.
// - Anything else changed in the tree (another session's work, a stray file) stops it before anything is committed:
//   the check would test it and it would not be pushed. It is left alone and named.
// - A branch behind its remote stops it too, before the commit, so a long check is not followed by a refused push.
// - Every commit's added lines in .md files are held to the text rule (no em dashes). A commit of .md files only
//   gets nothing more: no build, no check, as a docs commit needs no deploy.
// - Any other commit runs `bun run check` where the project keeps it (the nearest package.json with a check script,
//   from here up to the top of the repo): kit check in an app, the app's own check where it has one, scripts/check.sh
//   in the kit. A pass is exit 0 with ALL OK in what it printed; it then writes out/check-ok naming the commit beside
//   that package.json (kit check does too), so the deploy script that follows needs no second check.
// - A failed check leaves the commit here, unpushed, and says so. `kit commit --recheck` checks that commit again
//   (resumed: what failed and what changed since) and pushes it on ALL OK, when there is nothing new to commit.
// - In the kit itself the commit says which lane its check ran: a line "Check-Lane: fast" or "Check-Lane: full" among
//   the message's last lines, so a release's notes carry it. The lane is the rule's, read before the commit is made;
//   KIT_LANE=full asks for the whole check.
import { $ } from "bun";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const EM = "—";

export interface CommitArgs { message?: string; messageFile?: string; paths: string[]; recheck?: boolean }

/** A message with the lane its check ran said among its last lines (its trailers): before a Co-Authored-By line when
 *  it ends with one, so the message still ends as it did; else as its last line, after a blank one. */
export function withLane(message: string, lane: string): string {
  const lines = message.replace(/\s+$/, "").split("\n"), said = `Check-Lane: ${lane}`;
  let at = lines.length;
  while (at > 0 && /^[A-Za-z][A-Za-z-]*: \S/.test(lines[at - 1]!)) at--;          // the trailers the message ends with
  if (at === lines.length) return `${lines.join("\n")}\n\n${said}\n`;             // it has none
  if (at > 0 && lines[at - 1]!.trim() !== "") return `${lines.join("\n")}\n\n${said}\n`;   // those were its body's last lines, not trailers
  return `${[...lines.slice(0, at), said, ...lines.slice(at)].join("\n")}\n`;
}

class Stop extends Error {}
const stop = (msg: string): never => { throw new Stop(msg); };

/** Every changed path in the tree, relative to its top (both sides of a rename), untracked files included. */
async function changed(top: string): Promise<string[]> {
  const raw = await $`git -C ${top} status --porcelain=v1 -z --untracked-files=all`.quiet().text();
  const parts = raw.split("\0").filter(Boolean), out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const e = parts[i]!, xy = e.slice(0, 2);
    out.push(e.slice(3));
    if (/[RC]/.test(xy)) out.push(parts[++i]!);   // -z gives a rename's old path as the next entry
  }
  return out;
}

const under = (p: string, named: string) => p === named || p.startsWith(`${named}/`);

/** The folder whose package.json says how this project is checked: from `from` up to `top`. */
function checkHome(from: string, top: string): string | null {
  for (let d = from; ; d = dirname(d)) {
    const pj = join(d, "package.json");
    if (existsSync(pj) && (JSON.parse(readFileSync(pj, "utf8")) as { scripts?: Record<string, string> }).scripts?.check) return d;
    if (d === top || d === dirname(d)) return null;
  }
}

/** Run the check with its output passed through; true when it exits 0 and printed ALL OK. */
async function runCheck(dir: string): Promise<boolean> {
  const p = Bun.spawn(["bun", "run", "check"], { cwd: dir, stdout: "pipe", stderr: "inherit", stdin: "ignore" });
  let tail = "";
  const dec = new TextDecoder();
  for await (const chunk of p.stdout) {
    process.stdout.write(chunk);
    tail = (tail + dec.decode(chunk, { stream: true })).slice(-4000);
  }
  return (await p.exited) === 0 && /(^|\n)\s*(\S+: )?ALL OK\b/.test(tail);
}

export async function commit(a: CommitArgs): Promise<void> {
  try { await run(a); } catch (e) {
    if (e instanceof Stop) { console.error(`kit commit: ${e.message}`); process.exit(1); }
    throw e;
  }
}

/** `kit commit --recheck`: the commit that is here and not pushed, checked again and
 *  pushed on ALL OK. For a check that failed on something that needs no fix (a timing hold on a busy box), or whose
 *  fix was committed without a check: there is nothing new to commit, so plain kit commit has nothing to do. The
 *  check is resumed (KIT_RESUME=1): what failed, and what changed since it passed. */
async function recheck() {
  const top = (await $`git rev-parse --show-toplevel`.quiet().nothrow().text()).trim();
  if (!top) stop("run this inside a git checkout");
  if ((await $`git -C ${top} status --porcelain`.quiet().text()).trim()) stop("--recheck checks what is committed: commit or put away what is changed here first");
  const up = (await $`git -C ${top} rev-parse --abbrev-ref --symbolic-full-name @{u}`.quiet().nothrow().text()).trim();
  if (!up) stop("this branch has no remote branch to push to (git push -u first)");
  await $`git -C ${top} fetch -q`.quiet().nothrow();
  const ahead = Number((await $`git -C ${top} rev-list --count @{u}..HEAD`.quiet().text()).trim()), behind = Number((await $`git -C ${top} rev-list --count HEAD..@{u}`.quiet().text()).trim());
  if (behind) stop(`this branch is ${behind} commit(s) behind ${up}: bring it up to date first`);
  if (!ahead) stop(`nothing here is ahead of ${up}: there is no commit to check again`);
  const head = (await $`git -C ${top} rev-parse --short HEAD`.quiet().text()).trim();
  const home = checkHome(process.cwd(), top) ?? stop(`no package.json with a check script between here and ${top}`);
  console.log(`kit commit: ${head} (${ahead} commit(s) ahead of ${up}) checked again: bun run check in ${relative(top, home) || "."}, resumed`);
  process.env.KIT_RESUME = "1";
  if (!(await runCheck(home))) stop(`the check did not end ALL OK, so ${head} stays here and is not pushed`);
  mkdirSync(join(home, "out"), { recursive: true });
  writeFileSync(join(home, "out/check-ok"), head + "\n");
  const p = await $`git -C ${top} push -q`.quiet().nothrow();
  if (p.exitCode) stop(`${head} is checked, but the push failed: ${p.stderr.toString().trim()}`);
  console.log(`kit commit: ${head} pushed to ${up}, checked ALL OK`);
}

async function run(a: CommitArgs) {
  if (a.recheck) { if (a.message || a.messageFile || a.paths.length) stop("--recheck takes no message and no paths: it checks the commit that is here"); return recheck(); }
  if (!!a.message === !!a.messageFile) stop("give the message once: -m MSG or -F FILE");
  const message = a.message ?? (existsSync(a.messageFile!) ? readFileSync(a.messageFile!, "utf8") : stop(`no message file at ${a.messageFile}`));
  if (!message.trim()) stop("the message is empty");
  if (!a.paths.length) stop("name the paths to commit, one by one (kit commit -m MSG -- PATH...)");
  const top = (await $`git rev-parse --show-toplevel`.quiet().nothrow().text()).trim();
  if (!top) stop("run this inside a git checkout");

  // the paths, relative to the top of the repo
  const named = a.paths.map((p) => relative(top, resolve(p)).replace(/\/+$/, ""));
  for (const [i, n] of named.entries()) {
    if (!n || n.startsWith("..")) stop(`${a.paths[i]}: name paths inside the repo one by one, not the repo itself`);
  }
  const now = await changed(top);
  const outside = now.filter((p) => !named.some((n) => under(p, n)));
  if (outside.length) {
    stop(`refusing: these are changed but not named, so the check would test them and they would not be pushed. ` +
      `Commit them on their own, or leave them to whoever is working on them:\n  ${outside.join("\n  ")}`);
  }
  const idle = named.filter((n) => !now.some((p) => under(p, n)));
  if (idle.length) stop(`nothing changed at ${idle.join(", ")}`);
  const files = now.filter((p) => named.some((n) => under(p, n)));

  // the branch, its remote, and not behind it
  const branch = (await $`git -C ${top} rev-parse --abbrev-ref HEAD`.quiet().text()).trim();
  const up = (await $`git -C ${top} rev-parse --abbrev-ref --symbolic-full-name @{u}`.quiet().nothrow().text()).trim();
  if (!up) stop(`${branch} has no remote branch to push to (git push -u first)`);
  const fetched = await $`git -C ${top} fetch -q`.quiet().nothrow();
  if (fetched.exitCode) stop(`git fetch failed: ${fetched.stderr.toString().trim()}`);
  const behind = Number((await $`git -C ${top} rev-list --count HEAD..@{u}`.quiet().text()).trim());
  if (behind) stop(`${branch} is ${behind} commit(s) behind ${up}: bring it up to date first`);

  // stage the named paths, then the text rule on what is added to .md files
  await $`git -C ${top} add -A -- ${named}`.quiet();
  const docs = files.filter((f) => f.endsWith(".md"));
  const diff = docs.length ? await $`git -C ${top} diff --cached -U0 -- ${docs}`.quiet().nothrow().text() : "";
  const dashes = diff.split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++") && l.includes(EM));
  if (dashes.length) {
    await $`git -C ${top} reset -q -- ${named}`.quiet().nothrow();
    stop(`no em dashes in shipped text; ${dashes.length} added line(s) have one (nothing committed):\n  ${dashes.slice(0, 5).map((l) => l.slice(1, 120)).join("\n  ")}`);
  }

  // the kit's own commits say which lane their check runs (the rule's, read now, with the change staged)
  const docsFirst = files.every((f) => f.endsWith(".md"));
  let said = message;
  if (!docsFirst && existsSync(join(top, "bin/lane.ts")) && existsSync(join(top, "scripts/check.sh"))) {
    const ruled = Bun.spawnSync(["bun", "bin/lane.ts", "--lane"], { cwd: top }).stdout.toString().trim();
    if (ruled === "fast" || ruled === "full") said = withLane(message, process.env.KIT_LANE === "full" ? "full" : ruled);
  }
  const c = Bun.spawnSync(["git", "-C", top, "commit", "-q", "-F", "-"], { stdin: new TextEncoder().encode(said), stderr: "pipe" });
  if (c.exitCode) stop(`git commit failed: ${c.stderr.toString().trim()}`);
  const head = (await $`git -C ${top} rev-parse --short HEAD`.quiet().text()).trim();
  console.log(`kit commit: committed ${head} on ${branch}: ${files.length} file(s)`);

  const docsOnly = files.every((f) => f.endsWith(".md"));
  if (docsOnly) console.log("kit commit: .md files only: the text rule held, no build or check (a docs commit needs no deploy)");
  else {
    const home = checkHome(process.cwd(), top) ?? stop(`${head} is committed here and not pushed: no package.json with a check script between here and ${top}`);
    console.log(`kit commit: bun run check in ${relative(top, home) || "."}`);
    if (!(await runCheck(home))) stop(`the check did not end ALL OK, so ${head} stays committed here and is not pushed. Fix it and commit again, or undo the commit with git reset --soft HEAD~1`);
    mkdirSync(join(home, "out"), { recursive: true });
    writeFileSync(join(home, "out/check-ok"), head + "\n");
  }

  const p = await $`git -C ${top} push -q`.quiet().nothrow();
  if (p.exitCode) stop(`${head} is committed${docsOnly ? "" : " and checked"}, but the push failed: ${p.stderr.toString().trim()}`);
  console.log(`kit commit: ${head} pushed to ${up}${docsOnly ? "" : ", checked ALL OK"}`);
}
