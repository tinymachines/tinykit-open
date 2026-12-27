// The ceiling on a check step (bin/ceiling.ts): a step that never ends is stopped and said to have failed; one that
// ends is not held open by what it leaves running; the ceiling is read from KIT_CHECK_TIMEOUT.
import { expect, test } from "bun:test";
import { ceilingMinutes, withCeiling, CEILING_DEFAULT } from "../bin/ceiling";
import { mkdirSync } from "node:fs";

const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };

test("the ceiling is KIT_CHECK_TIMEOUT in minutes, or the default", () => {
  expect(ceilingMinutes({})).toBe(CEILING_DEFAULT);
  expect(ceilingMinutes({ KIT_CHECK_TIMEOUT: "90" })).toBe(90);
  expect(ceilingMinutes({ KIT_CHECK_TIMEOUT: "0.5" })).toBe(0.5);
  for (const bad of ["", "0", "-3", "soon"]) expect(ceilingMinutes({ KIT_CHECK_TIMEOUT: bad })).toBe(CEILING_DEFAULT);
});

test("a step that ends gives its own exit code", async () => {
  const r = await withCeiling(["sh", "-c", "exit 3"], process.env, 1);
  expect(r).toMatchObject({ code: 3, timedOut: false });
});

test("a step that never ends is stopped at the ceiling, with its children", async () => {
  // the folder is the test's own to make: git keeps no empty folder, so a fresh checkout (a worktree) has none
  mkdirSync(`${import.meta.dir}/fixtures`, { recursive: true });
  const pidFile = `${import.meta.dir}/fixtures/.ceiling-${process.pid}.pid`;
  // a parent that ignores the polite stop, and a child of its own: both must be gone
  const r = await withCeiling(["sh", "-c", `trap '' TERM; sleep 300 & echo $! > ${pidFile}; wait`], process.env, 0.01, 300);
  const kid = Number((await Bun.file(pidFile).text()).trim());
  await Bun.sleep(200);
  expect(r.timedOut).toBe(true);
  expect(r.code).toBe(1);
  expect(alive(kid)).toBe(false);
  await Bun.$`rm -f ${pidFile}`;
}, 15000);

test("a step that exits is not held open by a grandchild it leaves running", async () => {
  const t0 = Date.now();
  // the script dies with 7 while something it started lives on, holding the same output
  const r = await withCeiling(["sh", "-c", "sleep 20 & exit 7"], process.env, 1);
  expect(r).toMatchObject({ code: 7, timedOut: false });
  expect(Date.now() - t0).toBeLessThan(5000);
  await Bun.$`pkill -f "^sleep 20$"`.nothrow().quiet();
}, 15000);
