// The page holds its scale on a phone.
//
// Safari on iOS and iPadOS zooms the page in when a field set smaller than 16px takes the focus, and leaves it
// zoomed. The kit's fields are 16px and over, but the kit's text size puts zoom on the body (down to 0.8), and an app
// can do the same, so a 16px field can show at under 16px and draw the zoom anyway. maximum-scale=1 in the viewport
// stops it. Safari has ignored maximum-scale and user-scalable for the reader's own pinch since iOS 10, so the pinch
// still zooms there. Every browser on an iPhone or iPad is WebKit (Chrome, Firefox, Edge, the apps' own browsers), so
// this covers them all; an iPad asking for the desktop site calls itself a Mac with a touch screen. Elsewhere (Chrome
// and Samsung Internet on Android, Firefox) maximum-scale would take the pinch away from the reader, and those
// browsers never zoom on a field's focus, so the line goes in on iOS and iPadOS only.
//
// The rest is CSS (kiosk.css): touch-action: manipulation on <html> ends double-tap zoom in every browser (a widget's
// own none or pan-y still holds inside it), and text-size-adjust: 100% stops iOS and Android enlarging text when the
// phone turns sideways.

const VIEWPORT = "width=device-width, initial-scale=1.0, viewport-fit=cover";

/** iOS or iPadOS, in any of its browsers. */
export function isAppleTouch(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iP(hone|od|ad)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

let held = false;
/** Once, at start (startTheme calls it): on iOS and iPadOS, maximum-scale=1 in the viewport, so focusing a field never zooms. */
export function holdZoom() {
  if (held || typeof document === "undefined") return;
  held = true;
  if (!isAppleTouch()) return;
  let m = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!m) { m = document.createElement("meta"); m.name = "viewport"; m.content = VIEWPORT; document.head.append(m); }
  if (!/maximum-scale/.test(m.content)) m.content = `${m.content.replace(/[\s,]+$/, "")}, maximum-scale=1`;
}
