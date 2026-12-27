// The telemetry box. One small box on the footer's top edge: frames a second and the time between frames, memory
// where the browser will say, and the Cel Engine's characters and parts when the page has any. It shows on every page
// while the dev server runs or the device's debug flag is set (?debug=1 sets it, ?debug=0 clears it), and on the
// pages in the Menu's door whose id is "experimental". For development: it is allowed to be in the way, and it takes
// no presses, so what is under it still does. SiteFooter carries it; the workings, and when it shows, are
// lib/telemetry.ts.
import { useEffect, useState } from "react";
import { app, key } from "../app";
import { useCopy } from "../lib/copy";
import { celCount, FrameMeter, readMemory, telemetryWhy, type CelCount, type Frames, type Memory, type Why } from "../lib/telemetry";

interface Seen { frames: Frames | null; mem: Memory; cel: CelCount }
const store = () => { try { return localStorage; } catch { return null; } };
const why = (path: string): Why | null => telemetryWhy({ dev: import.meta.env.DEV, path, search: location.search, store: store(), key: key("debug"), doors: app().doors });

export function Telemetry({ path }: { path: string }) {
  const t = useCopy();
  const [on, setOn] = useState<Why | null>(() => why(path));
  const [seen, setSeen] = useState<Seen | null>(null);
  useEffect(() => { setOn(why(path)); }, [path]);

  useEffect(() => {
    if (!on) return;
    const meter = new FrameMeter();
    let raf = 0;
    const tick = (now: number) => { meter.tick(now); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    const read = () => setSeen({ frames: meter.read(), mem: readMemory(performance, navigator), cel: celCount(document) });
    const every = setInterval(read, 500);
    const hidden = () => meter.reset();                        // the gap across a hidden tab is not a slow frame
    document.addEventListener("visibilitychange", hidden);
    return () => { cancelAnimationFrame(raf); clearInterval(every); document.removeEventListener("visibilitychange", hidden); };
  }, [on]);

  if (!on) return null;
  const f = seen?.frames, m = seen?.mem, c = seen?.cel;
  return (
    <aside className="tc-tele" aria-label={t("kit.telemetry.label")} data-k="telemetry" data-why={on}>
      <span className="why">{t(`kit.telemetry.why.${on}`)}</span>
      <span data-k="tele-fps" data-n={f ? f.fps.toFixed(1) : ""}>{f ? t("kit.telemetry.fps", { n: Math.round(f.fps) }) : t("kit.telemetry.wait")}</span>
      {f && <span data-k="tele-ms">{t("kit.telemetry.ms", { ms: f.ms.toFixed(1), worst: Math.round(f.worst) })}</span>}
      {m && <span data-k="tele-mem" data-offered={m.usedMB != null || m.deviceGB != null ? "yes" : "no"}>
        {m.usedMB != null ? t("kit.telemetry.mem", { mb: Math.round(m.usedMB) }) : t("kit.telemetry.noMem")}
        {m.deviceGB != null ? t("kit.telemetry.device", { gb: m.deviceGB }) : ""}
      </span>}
      {c && c.characters > 0 && <span data-k="tele-cel" data-n={`${c.characters},${c.parts}`}>{t("kit.telemetry.cel", { n: c.characters, parts: c.parts, shown: c.shown })}</span>}
    </aside>
  );
}
