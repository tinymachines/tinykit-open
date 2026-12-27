// The life of a press that waits on its work (WorkButton and PressButton share it): pressed, it is busy and a second
// press waits; when the work ends it says what came of it, a failure as a failure, for `resultFor` ms (0: until the
// next press). Kept out of the components so a page re-rendering on every poll does not lose the line: the state is the
// button's own.
import { useEffect, useRef, useState } from "react";

export type PressResult = { text: string; failed: boolean } | null;

export function usePress(onPress: () => Promise<unknown>, done: string | ((result: unknown) => string), resultFor: number) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PressResult>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; if (timer.current) clearTimeout(timer.current); }; }, []);

  async function press() {
    if (busy) return;
    if (timer.current) clearTimeout(timer.current);
    setResult(null); setBusy(true);
    try {
      const r = await onPress();
      if (!alive.current) return;
      const text = typeof done === "function" ? done(r) : done;
      setResult(text ? { text, failed: false } : null);
    } catch (e) {
      if (!alive.current) return;
      setResult({ text: e instanceof Error ? e.message : String(e), failed: true });
    } finally {
      if (alive.current) setBusy(false);
    }
    if (resultFor > 0) timer.current = setTimeout(() => { if (alive.current) setResult(null); }, resultFor);
  }
  return { busy, result, press };
}
