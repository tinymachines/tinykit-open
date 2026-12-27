// Whether the browser says it is online, followed (the window's online and offline events). lib/job reads the same
// isOnline() to pause a job's asking, so a page that holds a press off while offline and the job it follows agree.
// From an app's OSINT page, which kept a copy.
//   const online = useOnline();   <WorkButton ... disabled={!online} />
import { useEffect, useState } from "react";

/** the browser's word now: true unless it says it is offline (and where there is no navigator, as in a test) */
export const isOnline = (): boolean => typeof navigator === "undefined" || navigator.onLine !== false;

export function useOnline(): boolean {
  const [on, setOn] = useState(isOnline);
  useEffect(() => {
    const up = () => setOn(true), down = () => setOn(false);
    setOn(isOnline());
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", down); };
  }, []);
  return on;
}
