// The shape of a theme, and nothing else: no browser globals, no kit code. app.ts types its config from
// here, so an app's Node-side tsconfig (the one that checks vite.config.ts through the app's config) never
// reaches theme.ts, which names document and matchMedia. theme.ts re-exports these; import from either.
export type TokenId =
  | "ground" | "sheet" | "ink" | "ink2" | "mute" | "line" | "tint" | "brand" | "brandBg" | "onInk" | "onInkMute"
  | "alert" | "mapSea" | "mapLand" | "mapLine";

export interface TokenInfo { id: TokenId; label: string; what: string; core: boolean; vars: string[] }

export type Colors = Record<TokenId, string>;
/** The Menu's own colours, when a theme sets them; otherwise lib/theme menu() works them out. */
export interface MenuColors { bg: string; ink: string; quiet: string; mark: string }
/** Where the page meets the footer: the kit's wave with a crest along it, a straight line, or nothing (no
 *  wave, no line, no fade: the footer meets the page at its own edge). `color` is the crest or the line, six-digit hex;
 *  a wave without one takes the duck's yellow, a line without one the theme's Lines. `kind` unset: the app's own kind
 * (defineApp theme.edge), else a straight line (the wave until then), in the theme's `color` (v0.3.79: so a
 *  built-in's colour rides the app's wave or line). The whole thing unset: the app's edge, colour and all. */
export type EdgeKind = "wave" | "line" | "none";
export interface Edge { kind?: EdgeKind; color?: string }
/** `link`: the colour of a text link on the page and on panels, six-digit hex, when a theme wants
 *  one other than its brand. Unset: the brand, which every theme already holds to 4.5:1 on both. */
export interface Theme { id: string; name: string; colors: Colors; menu?: MenuColors; edge?: Edge; link?: string }
