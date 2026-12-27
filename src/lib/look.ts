// lookNow(href): a link's click that opens the look widget's page ready to look: the phone asks for its orientation
// sensor only inside a tap (iPhone) and gives a page full screen only inside one (Android; iPhone has none for a
// page), so both are asked in the tap that opens it. A click with a modifier is the browser's own (a new tab). From
// an app's Home (Look at the sky, straight into Spot's view).
//   <a href="/look?full=1" onClick={lookNow("/look?full=1")}>Look at the sky</a>
import type { MouseEvent } from "react";
import { navigate } from "./router";

export function lookNow(href: string) {
  return async (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    void document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {});
    const D = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
    if (typeof D?.requestPermission === "function") await D.requestPermission().catch(() => "denied");
    navigate(href);
  };
}
