// The fixed footer, one line and nothing else: who is signed in (or Sign in) on the left, the version and how long
// since it was built on the right, "v0.3.62 · 12 min ago", kept fresh each minute. It reads "v0.1.0 · kit 0.3.201 ·
// 12 min ago": the kit the app is built on (lib/kit), in 11px where the rest of the footer is 13. On a phone the
// versions sit over the time, two short lines, so the block still fits beside the bio mark; from 700px it is one
// line. The commit and the build's exact time are in the tooltip. The wave on its top edge is chrome.css. On its top
// edge, when debug or dev mode is on or the page is an Experimental one, the telemetry box (components/Telemetry): it
// is not a line of the footer, and shows nothing otherwise. And the boot drawer's tab, for an app whose config asks
// for it.
import { embedded } from "../lib/embed";
import { useEffect, useState } from "react";
import { ago } from "../lib/ago";
import { app } from "../app";
import { servicesOf } from "../services";
import { KIT_VERSION } from "../lib/kit";
import { Telemetry } from "./Telemetry";

export function SiteFooter({ path }: { path: string }) {
  const mark = servicesOf(app()).mark;
  const { version, commit, date } = app().build;
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);
  const mode = app().frame?.pages?.[path];
  if (embedded()) return null;   // embedded (lib/embed): inside another page, the host is the frame
  // the boot drawer's tab is on every page of an app that asks for it, a page with no footer included
  if (mode === "none") return null;
  return (
    <footer className={`tc-foot${mode === "quiet" ? " is-quiet" : mode === "still" ? " is-still" : ""}`}>
      <Telemetry path={path} />
      
      <div className="tc-bar">
        <span className="who">
        </span>
        {mark && app().frame?.mark !== false && <a className="bio" href={mark} data-k="bio-link">{new URL(mark).host}</a>}
        <span className="build" title={`${commit}, built ${date.slice(0, 16).replace("T", " ")} UTC, on kit v${KIT_VERSION}`}>
          <span className="vers">v{version} · <span data-k="kit-version">kit {KIT_VERSION}</span></span>
          <span className="dot" aria-hidden="true"> · </span>
          <time dateTime={date}>{ago(date, now)}</time>
        </span>
      </div>
    </footer>
  );
}
