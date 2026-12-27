// One measured number: its name above, the number, its unit small beside it, a line under it if there is more to say
// (kiosk.css .stat .k .v). `Stats` is a row of them that wraps, so a phone shows two or three to a line and a desktop
// all of them. From traffic; some apps wrote the same markup their own way. Steady (lib/steady): a stat whose note
// wraps grows once and stays, so a live number does not shake the row.
import type { ReactNode } from "react";

export function Stat({ k, v, unit, note }: { k: ReactNode; v: ReactNode; unit?: string; note?: ReactNode }) {
  return (
    <div className="stat" data-steady="">
      <p className="k">{k}</p>
      <p className="v">{v}{unit ? <small>{unit}</small> : null}</p>
      {note ? <p>{note}</p> : null}
    </div>
  );
}

export function Stats({ children, label }: { children: ReactNode; label?: string }) {
  return <div className="stats" role={label ? "group" : undefined} aria-label={label}>{children}</div>;
}
