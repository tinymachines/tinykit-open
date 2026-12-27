// A ceiling on a step that may never end. `kit check` and `kit live` run an app's scripts/check-site.ts through this:
// twice on 2026-10-27 the script died or went silent under load and the check waited for good, and the roll scripts
// and sessions behind it waited too. A check that cannot end is worse than one that fails.
//   const r = await withCeiling(["bun", "run", "scripts/check-site.ts", origin], env, ceilingMinutes());
// The child writes straight to this process's output (no pipe), and only the child's own exit is waited for, so a
// grandchild that outlives it (a browser, say) cannot hold the step open. Past the ceiling the child is asked to stop
// (puppeteer closes its Chrome on SIGTERM), then it and its children are killed.
export const CEILING_DEFAULT = 30;

/** The ceiling in minutes: KIT_CHECK_TIMEOUT, or 30. A value that is not a number above zero is ignored. */
export function ceilingMinutes(env: Record<string, string | undefined> = process.env): number {
  const n = Number(env.KIT_CHECK_TIMEOUT);
  return Number.isFinite(n) && n > 0 ? n : CEILING_DEFAULT;
}

const childrenOf = (pid: number): number[] => {
  const out = Bun.spawnSync(["pgrep", "-P", String(pid)]).stdout.toString().trim();
  const kids = out ? out.split("\n").map(Number).filter(Boolean) : [];
  return [...kids, ...kids.flatMap(childrenOf)];
};
const kill = (pid: number, sig: NodeJS.Signals) => { try { process.kill(pid, sig); } catch { /* gone already */ } };

export interface Ended { code: number; timedOut: boolean; minutes: number }

/** Run a command to its end or to the ceiling, whichever is first. `code` is its exit code (1 when it was stopped). */
export async function withCeiling(cmd: string[], env: Record<string, string | undefined>, minutes: number, graceMs = 5000): Promise<Ended> {
  const t0 = Date.now();
  const proc = Bun.spawn(cmd, { stdin: "ignore", stdout: "inherit", stderr: "inherit", env });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<"late">((r) => { timer = setTimeout(() => r("late"), minutes * 60_000); });
  const first = await Promise.race([proc.exited, late]);
  clearTimeout(timer);
  const took = () => (Date.now() - t0) / 60_000;
  if (first !== "late") return { code: first, timedOut: false, minutes: took() };
  const kids = childrenOf(proc.pid);
  kill(proc.pid, "SIGTERM");
  await Promise.race([proc.exited, Bun.sleep(graceMs)]);
  for (const k of [...kids, ...childrenOf(proc.pid), proc.pid]) kill(k, "SIGKILL");
  await Promise.race([proc.exited, Bun.sleep(2000)]);
  return { code: 1, timedOut: true, minutes: took() };
}
