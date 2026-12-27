// The theme mode as one square button in the header. It shows where it is now (the half-filled circle for Device, the
// moon, the sun) and says where a press goes. The same choice as the Menu's and /theme's, the reader's on every app
// on the kit.
//
// Every press changes what is seen. It was a round of three, Device, Dark, Light: on a phone set dark, the press from
// Device to Dark changed nothing, and on one set light the press from Light to Device changed nothing. Now a press
// goes to the other look, light or dark, and where that is the look the device itself asks for, the mode is Device,
// so the app goes on following the phone. The Menu and /theme still offer all three by name.
import { current, deviceDark, isDark, mode, setMode, useTheme } from "../lib/theme";
import { useCopy } from "../lib/copy";

type Mode = "auto" | "dark" | "light";

function Glyph({ m }: { m: Mode }) {
  if (m === "light") return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="12" r="4.5" fill="currentColor" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <line key={a} x1="12" y1="2.5" x2="12" y2="5" transform={`rotate(${a} 12 12)`} />)}
    </svg>
  );
  if (m === "dark") return <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" fill="currentColor" /></svg>;
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 3.5a8.5 8.5 0 0 1 0 17Z" fill="currentColor" />
    </svg>
  );
}

export function ModeButton() {
  const st = useTheme(), m = mode(st.pick), t = useCopy();
  const WORD = { auto: t("kit.mode.auto"), dark: t("kit.mode.dark"), light: t("kit.mode.light") };
  // a theme outside the app's pair (picked on /theme) is its own place: a press goes back to the pair, following the device
  const other = isDark(current()) ? "light" : "dark";
  const now: Mode = m ?? "auto", next: Mode = !m ? "auto" : deviceDark() === (other === "dark") ? "auto" : other;
  const said = m ? WORD[m] : current().name;
  return (
    <button type="button" className="head-btn mode-btn" data-k="head-mode" data-mode={m ?? "other"} aria-label={t("kit.mode.said", { now: said, next: WORD[next] })} title={t("kit.mode.title", { now: said, next: WORD[next] })}
      onClick={() => setMode(next)}><Glyph m={now} /></button>
  );
}
