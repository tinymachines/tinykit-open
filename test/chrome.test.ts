// One setting for the browser every step of a check opens (bin/chrome.ts): CHROME, or Google's own place on Linux.
// The browser here is a script that notes it was started and then is the real one, at a path no step has written.
import { describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromeMissing, chromePath, DEFAULT_CHROME } from "../bin/chrome";
import { outsideLoads } from "../bin/outside";

const kit = resolve(import.meta.dir, "..");
const real = chromePath();
function noted() {
  const dir = mkdtempSync(join(tmpdir(), "kit-chrome-"));
  const at = join(dir, "my chrome"), log = join(dir, "started");
  writeFileSync(at, `#!/bin/sh\necho started >> "${log}"\nexec "${real}" "$@"\n`);
  chmodSync(at, 0o755);
  return { dir, at, starts: () => (existsSync(log) ? readFileSync(log, "utf8").trim().split("\n").length : 0), done: () => rmSync(dir, { recursive: true, force: true }) };
}

describe("the one Chrome", () => {
  test("CHROME, or the default; an empty CHROME is none", () => {
    expect([chromePath({ CHROME: "/opt/c" }), chromePath({ CHROME: " " }), chromePath({})]).toEqual(["/opt/c", DEFAULT_CHROME, DEFAULT_CHROME]);
  });
  test("a path that is not a program is said, with what to do", () => {
    expect(chromeMissing({ CHROME: "/nowhere/chrome" })).toMatch(/^\/nowhere\/chrome is not a browser.*CHROME names it/);
    expect(chromeMissing({ CHROME: tmpdir() })).toMatch(/is not a browser/);
    const f = join(mkdtempSync(join(tmpdir(), "kit-chrome-")), "c");
    writeFileSync(f, "");
    chmodSync(f, 0o644);
    expect(chromeMissing({ CHROME: f })).toMatch(/is not a browser/);
    chmodSync(f, 0o755);
    expect(chromeMissing({ CHROME: f })).toBeNull();
  });
  test("no step in bin/ writes a browser's path of its own", async () => {
    let launches = 0;
    for (const f of new Bun.Glob("**/*.ts").scanSync(join(kit, "bin"))) {
      const s = await Bun.file(join(kit, "bin", f)).text();
      if (f !== "chrome.ts") expect([f, /google-chrome"/.test(s)]).toEqual([f, false]);
      for (const m of s.matchAll(/executablePath: ([^,}]+)/g)) { if (f === "nohosts.ts") continue; launches++; expect([f, m[1]]).toEqual([f, "chromePath()"]); }
    }
    expect(launches).toBeGreaterThanOrEqual(5);
  });
  test("the outside-loads step, which had one fixed path, opens the one CHROME names", async () => {
    const c = noted(), was = process.env.CHROME;
    const s = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response("<!doctype html><title>t</title><p>t", { headers: { "content-type": "text/html" } }) });
    process.env.CHROME = c.at;
    try { await outsideLoads(`http://127.0.0.1:${s.port}`, ["/"], []); expect(c.starts()).toBe(1); }
    finally { if (was === undefined) delete process.env.CHROME; else process.env.CHROME = was; s.stop(true); c.done(); }
  }, 60_000);
  test("an app's own script that writes a fixed path opens it too, under kit check's preload", async () => {
    const c = noted();
    symlinkSync(join(kit, "example/node_modules"), join(c.dir, "node_modules"));
    mkdirSync(join(c.dir, "scripts"));
    writeFileSync(join(c.dir, "scripts/check-site.ts"), `import puppeteer from "puppeteer-core";\nconst b = await puppeteer.launch({ executablePath: "/nowhere/google-chrome", headless: true, args: ["--no-sandbox"] });\nconsole.log(await b.version()); await b.close();\n`);
    try {
      const p = Bun.spawn(["bun", "run", "--preload", join(kit, "bin/nohosts.ts"), "scripts/check-site.ts"], { cwd: c.dir, env: { ...process.env, CHROME: c.at }, stdout: "pipe", stderr: "pipe" });
      expect([await new Response(p.stdout).text().then((t) => /Chrome/.test(t)), await p.exited, c.starts()]).toEqual([true, 0, 1]);
    } finally { c.done(); }
  }, 60_000);
});
