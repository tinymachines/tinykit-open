// How the app looks, in the header (defineApp: frame.header.look): text size a tenth smaller or larger. Light, Device
// or Dark moved to its own square button beside the Menu (components/ModeButton), on every app. The same choices are
// the reader's everywhere: the Menu's top lines, /theme, every app on the kit. Shown at a desk's width; on a phone
// the header has no room, and the Menu carries them.
import { setTheme, useTheme, ZOOM } from "../lib/theme";

export function LookControls() {
  const st = useTheme();
  const step = (by: number) => setTheme({ zoom: Math.min(ZOOM.max, Math.max(ZOOM.min, Math.round((st.zoom + by) * 10) / 10)) });
  return (
    <div className="look">
      <span className="look-size" role="group" aria-label={`Text size, ${Math.round(st.zoom * 100)}%`}>
        {([-0.1, 0.1] as const).map((by) => {
          // the letter A at the size a press gives (the header is under the page's zoom, so 20 * target / now)
          const to = Math.round((st.zoom + by) * 10) / 10, smaller = by < 0;
          return (
            <button key={by} type="button" className={smaller ? "smaller" : "larger"} aria-label={smaller ? "Smaller text" : "Larger text"} title={`Text at ${Math.round(to * 100)}%`}
              disabled={smaller ? st.zoom <= ZOOM.min : st.zoom >= ZOOM.max} onClick={() => step(by)} style={{ fontSize: `${(20 * Math.max(to, 0.5)) / st.zoom}px` }}>A</button>
          );
        })}
      </span>
    </div>
  );
}
