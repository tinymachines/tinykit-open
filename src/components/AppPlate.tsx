// An app as a badge: its mark on its own theme's ground with the theme's brand as the border (AppPlate), the theme it
// opens in as a chip in its own colours, its name in its ink on its ground with its brand as a dot (ThemeChip), and
// its family as a chip with the family's hue (FamilyChip). Their colours are the app's own data (lib/atlas), not this
// page's tokens: the same app looks the same on every page that shows it. The words are in the chip, so a chip never
// says something by colour alone. From tinykit's Home (Badge) and world's map (Plate).
import type { Family, Swatch } from "../lib/atlas";
import { t, tc } from "../lib/copy";

export function AppPlate({ logo, logoDark, theme, size = 36 }: { logo: string | null; logoDark?: string | null; theme?: Swatch | null; size?: number }) {
  const mark = theme?.dark && logoDark ? logoDark : logo;
  if (!mark) return null;
  return <span className="app-plate" style={theme ? { background: theme.ground, borderColor: theme.brand } : undefined}><img src={mark} alt="" width={size} height={size} /></span>;
}

export function ThemeChip({ swatch, small = false }: { swatch: Swatch; small?: boolean }) {
  return <span className={`app-chip theme${small ? " small" : ""}`} style={{ background: swatch.ground, color: swatch.ink, borderColor: swatch.sheet }} title={t("kit.chip.opensIn", { name: tc(`kit.theme.names.${swatch.id}`, swatch.name) })}><i style={{ background: swatch.brand }} />{tc(`kit.theme.names.${swatch.id}`, swatch.name)}</span>;
}

export function FamilyChip({ family, small = false }: { family: Family; small?: boolean }) {
  return <span className={`app-chip family${small ? " small" : ""}`} title={t("kit.chip.family", { name: family.name })}><i style={{ background: family.hex }} />{family.name}</span>;
}
