// Preloaded by kit check into an app's own check (bun run --preload bin/nohosts.ts scripts/check-site.ts; chunk 5): every
// Chrome that script launches, through puppeteer-core or Playwright, is told that the production hosts do not resolve
// (bin/hosts.ts). The script launches its browsers itself and need not know; kit live does not preload it.
// And the browser is the one CHROME names, whatever path the script has written (bin/chrome.ts).
import { chromeSaid } from "./chrome";
import { withRules } from "./hosts";

type Launch = (o?: { args?: string[]; executablePath?: string }) => unknown;
const wrap = (m: { launch?: Launch } | undefined) => {
  if (!m || typeof m.launch !== "function") return;
  const was = m.launch.bind(m);
  m.launch = (o = {}) => was({ ...o, ...(chromeSaid() ? { executablePath: chromeSaid()! } : {}), args: withRules(o.args) });
};
for (const name of ["puppeteer-core", "puppeteer"]) {
  let at = "";
  try { at = Bun.resolveSync(name, process.cwd()); } catch { continue; }
  wrap(((await import(at)) as { default?: { launch?: Launch } }).default);
}
for (const name of ["playwright-core", "playwright"]) {
  let at = "";
  try { at = Bun.resolveSync(name, process.cwd()); } catch { continue; }
  const m = (await import(at)) as { chromium?: { launch?: Launch }; default?: { chromium?: { launch?: Launch } } };
  wrap(m.chromium ?? m.default?.chromium);
}
