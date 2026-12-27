// "12 min ago", "3 hours ago", "5 days ago": how long since a moment, in words, for the footer's build line. The
// exact time goes in a tooltip beside it. In the reader's language (kit.ago.*).
import { t } from "./copy";

export function ago(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (s < 60) return t("kit.ago.now");
  if (s < 3600) return t("kit.ago.min", { n: Math.floor(s / 60) });
  if (s < 86400) return t("kit.ago.hour", { n: Math.floor(s / 3600) });
  if (s < 30 * 86400) return t("kit.ago.day", { n: Math.floor(s / 86400) });
  if (s < 365 * 86400) return t("kit.ago.month", { n: Math.floor(s / (30 * 86400)) });
  return t("kit.ago.year", { n: Math.floor(s / (365 * 86400)) });
}
