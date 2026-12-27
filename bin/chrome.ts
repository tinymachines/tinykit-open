// The one Chrome every step of a check opens: the path in CHROME, or where Google's own package puts it on Linux. Each
// step in bin/ asks here, and an app's own scripts/check-site.ts is sent here too when CHROME is said (bin/nohosts.ts),
// whatever path the script names. Until this file two steps (outside loads, boot first) took one fixed path alone.
//   CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" bun run check
//   CHROME=/usr/bin/chromium bun run check
import { accessSync, constants, statSync } from "node:fs";

export const DEFAULT_CHROME = "/usr/bin/google-chrome";

/** CHROME as it was said, or null: an empty value is the same as none. */
export const chromeSaid = (env: Record<string, string | undefined> = process.env): string | null => env.CHROME?.trim() || null;

/** The browser a check opens. */
export const chromePath = (env: Record<string, string | undefined> = process.env): string => chromeSaid(env) ?? DEFAULT_CHROME;

/** What is wrong with it, in words that say what to do; null where it is a file that can be run. */
export function chromeMissing(env: Record<string, string | undefined> = process.env): string | null {
  const at = chromePath(env);
  try {
    if (!statSync(at).isFile()) throw new Error("not a file");
    accessSync(at, constants.X_OK);
    return null;
  } catch {
    return `${at} is not a browser this can run: the check opens the app in Chrome or Chromium. ${chromeSaid(env) ? "CHROME names it: give the whole path of the program" : "Install Google Chrome, or say where yours is: CHROME=/path/to/chrome bun run check"}`;
  }
}
