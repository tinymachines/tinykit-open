// Control tiles: the deck's standard drawer content. One control as a button a thumb can hit, with one rule for its
// state, whatever the control. The words: the state is written under the name, so the button reads "Dome: small" or
// "Level: on". Lit: the tile takes the deck's pressed look whenever its state is not the off one. The meter: segments
// along the bottom edge, `step` of `steps` lit. A toggle is a pressed button to a screen reader (its on or off word
// is hidden from it, so the state is said once); a cycle's name is its content. No tile has an aria-label, so what is
// said is what is shown. TileGroup is a row of them under a small heading, three across (six on a wide or landscape
// screen with `wide`).
//   <TileGroup title="View"><ControlTile id="dome" kind="cycle" icon={ICONS.dome} name="Dome" value="small" steps={3} step={1} onClick={next} /></TileGroup>
import { useId, type ReactNode } from "react";
import { iconMarkup } from "../lib/macros";
import { useCopy } from "../lib/copy";

interface Face { icon?: string; name: string; value?: string }

function TileFace({ icon, name, value, hush }: Face & { hush: boolean }) {
  const t = useCopy();
  const svg = iconMarkup(icon);
  return (
    <>
      <span className="tc-tile-top">
        {svg && <span className="tc-tile-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />}
        <span className="tc-tile-name">{name}</span>
      </span>
      {value && <><span className="sr-only">{t("kit.tile.sep")}</span><span className="tc-tile-value" aria-hidden={hush || undefined}>{value}</span></>}
    </>
  );
}

export interface ControlTileProps extends Face {
  id?: string;
  kind: "toggle" | "cycle" | "action";
  /** lit: the state is not the off one */
  on?: boolean;
  /** the meter: `step` of `steps` segments lit */
  steps?: number; step?: number;
  hint?: string; disabled?: boolean;
  /** data-state, for the page's CSS and a check */
  state?: string;
  className?: string;
  /** data-k, for a check; "tile" when unsaid */
  k?: string;
  onClick: () => void;
}

export function ControlTile(p: ControlTileProps) {
  return (
    <button type="button" id={p.id} className={`tc-tile${p.className ? ` ${p.className}` : ""}`} data-k={p.k ?? "tile"} data-kind={p.kind} data-on={p.on ? "yes" : "no"} data-state={p.state}
      aria-pressed={p.kind === "toggle" ? !!p.on : undefined} title={p.hint} disabled={p.disabled} onClick={p.onClick}>
      <TileFace icon={p.icon} name={p.name} value={p.value} hush={p.kind === "toggle"} />
      {p.steps ? <span className="tc-tile-meter" aria-hidden="true">{Array.from({ length: p.steps }, (_, i) => <i key={i} data-lit={i < (p.step ?? 0) ? "" : undefined} />)}</span> : null}
    </button>
  );
}

/** A choice from a list as a tile: the phone's own picker, laid unseen over the tile, opens under the thumb. The tile's
 *  words are for the eye; the select (`children`) carries its own name and value to a screen reader. */
export function SelectTile(p: Face & { id?: string; on?: boolean; className?: string; k?: string; children: ReactNode }) {
  return (
    <div id={p.id} className={`tc-tile tc-tile-select${p.className ? ` ${p.className}` : ""}`} data-k={p.k ?? "tile"} data-kind="select" data-on={p.on ? "yes" : "no"}>
      <span className="tc-tile-face" aria-hidden="true"><TileFace icon={p.icon} name={p.name} value={p.value} hush={false} /></span>
      {p.children}
    </div>
  );
}

/** A group of tiles under a small heading: a named group to a screen reader. `wide`: six across on a wide screen. */
export function TileGroup({ title, id, wide, className, children }: { title?: string; id?: string; wide?: boolean; className?: string; children: ReactNode }) {
  const h = useId();
  return (
    <div id={id} className={`tc-tiles${wide ? " wide" : ""}${className ? ` ${className}` : ""}`} role="group" aria-labelledby={title ? h : undefined} data-k="tiles">
      {title && <h4 id={h}>{title}</h4>}
      {children}
    </div>
  );
}
