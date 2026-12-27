// The tiles a choice is made on, where an app looking for a tile picker will find them, and in two shapes a page file
// can name: `TilesOne`, one chosen (a one-of state), and
// `TilesMany`, several (a set). Big pressable tiles, each a label and a hint under it; the chosen ones ink-filled and
// marked with a check, never colour alone. A press gives the tile's value: a one-of is set to it, a set toggles it.
//
//   <TilesOne label="How big" options={[{ value: "s", label: "Small" }, { value: "l", label: "Large", hint: "Two people" }]} value={size} onPick={setSize} />
import { Tiles, type TileOption } from "./Steps";

export { Tiles, type TileOption };

export function TilesOne({ options, value, onPick, label }: { options: { value: string; label: string; hint?: string }[]; value: string; onPick: (v: string) => void; label: string }) {
  return <Tiles options={options} value={value} onPick={onPick} label={label} />;
}

export function TilesMany({ options, value, onPick, label }: { options: { value: string; label: string; hint?: string }[]; value: string[]; onPick: (v: string) => void; label: string }) {
  return <Tiles options={options} value={value} onPick={onPick} label={label} many />;
}
