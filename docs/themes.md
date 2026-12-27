# Themes

How an app on the kit is coloured, and what a reader can change. The code is `src/lib/theme.ts` (the store, the
checks, the CSS it writes), `src/lib/theme-types.ts` (the shape, with no browser in it, so an app's Node-side config
can name a theme), `src/pages/ThemePage.tsx` (the page every app has at `/theme`). This is the spec; the code says the
same in its comments, and the example's check holds it to this.

## What a theme is

A theme is fifteen colours, each a six-digit hex, and two things it may add: its own Menu colours and where the
page meets the footer. Everything else about how the app looks (type, spacing, the rules in `kiosk.css`) is the
kit's and the same under every theme: **themes change tokens, never the rules.**

```ts
interface Theme {
  id: string;        // a built-in's name ("paper"), or "c-" and up to 16 characters for a reader's own
  name: string;      // up to 40 characters, no < or >
  colors: Colors;    // the fifteen tokens below
  menu?: MenuColors; // { bg, ink, quiet, mark }: the Menu's own colours; worked out from the theme when absent
  edge?: Edge;       // { kind?: "wave" | "line" | "none", color? }: the footer's edge; the app's kind when kind is absent, the app's edge when all is
}
```

### The tokens

Each token is written to the CSS variables named, on `:root`, in one `<style id="tc-theme">` that is kept last in
the head so it wins over every stylesheet. `core` ones are shown first in the builder; the rest are under More.

| id | label | what it paints | variables | core |
|---|---|---|---|---|
| `ground` | Page | the page behind everything | `--ground` | yes |
| `sheet` | Panels | panels, cards, the header and the menu | `--sheet` | yes |
| `ink` | Text | headings, labels and buttons | `--ink` | yes |
| `mute` | Quiet text | small labels, dates and notes | `--mute` | yes |
| `brand` | Brand | the name in the header, the Menu button, links in the menu | `--brand`, `--c1` | yes |
| `brandBg` | Footer | the footer and its edge | `--brand-bg` | yes |
| `onInk` | Footer text | text on the footer | `--on-brand` | yes |
| `line` | Lines | borders and rules | `--line` | yes |
| `ink2` | Body text | paragraphs | `--ink2` | |
| `tint` | Highlight | notices and the fill under a hovered button | `--tint` | |
| `onInkMute` | Footer quiet text | the build line in the footer | `--on-brand-mute` | |
| `alert` | Warning | error messages | `--alert` | |
| `mapSea` | Map sea | water on the maps | `--map-sea` | |
| `mapLand` | Map land | land on the maps | `--map-land` | |
| `mapLine` | Map coast | coastlines on the maps | `--map-line` | |

A name to know: `onInk` is **footer text on the footer** (`--on-brand`), checked against `brandBg`. Text drawn on an
`ink` panel (a badge, the chart tooltip, `kiosk.css`'s `.ink`) is not a token: it is `--on-ink`, worked out below.

### What the theme works out

Written with the tokens, so a stylesheet can use them, never set by a theme:

- `--on-ink` and `--on-ink-mute`: text on an ink panel. The panels' colour, which every theme holds at 7:1 against
  its ink, and a quiet shade of it stepped toward the ink until it reads at 4.5:1.
- `--menu-bg`, `--menu-ink`, `--menu-quiet`, `--menu-mark`: the Menu's colours. A theme's own when it sets `menu`.
  Else: a dark brand that reads at 6:1 against the panels is the panel itself, in the panels' colour (Paper's navy);
  a mid-dark brand on a light theme gives way to the ink panel; a bright brand on a dark theme (Cyan, Ember) would be
  a slab of neon, so the panel is the panels' colour tinted with the brand, in the theme's text, and the brand marks
  the current door. The quiet text steps toward the text until it reads at 4.5:1; the mark is the focus teal, else the
  duck's yellow, else the text, whichever first reads at 3:1.
- `--series1`, `--c2`, `--c3`, `--c0`, `--deep`: the chart series. Not editable: two validated palettes (all pairs
  colour-blind separable, in one lightness band, 3:1 on the surface), one for light panels and one for dark. A theme is
  dark when its panels' luminance is under 0.18 (`isDark`); that also sets `color-scheme`.
- `--wave`, `--edge-h`, `--edge-fade`: the footer's edge, below.
- `--logo-plate` and `--logo-pad` on a dark theme: the duck logo is drawn in navy, so on a dark header it sits on a
  small plate of the logo's paper.
- `--serif`, when the reading font is sans: the sans stack.

The theme in force is also named on the document: `<html data-theme="paper" data-scheme="light">`, so an app's CSS can
key on it.

### The footer's edge (the line by default, a colour alone)

Where the page meets the footer. `chrome.css` draws it as the footer's `::after` (the edge itself) and `::before` (a
36px fade of the page into the ground above it); the theme says which, through `edge`:

| `edge.kind` | what is drawn | `edge.color` |
|---|---|---|
| `wave` | the kit's wave, 14px: the footer colour rising in a gentle curve with a 2px crest along it, and the fade above | the crest; the duck bill's yellow `#f9c310` when unset |
| `line` | a straight edge with a 2px line along it, and the fade above | the line; the theme's `line` token (Lines) when unset |
| `none` | nothing: no wave, no line, no fade; the footer meets the page at its own edge | none |

A theme that sets no `edge` takes the app's (`defineApp({ theme: { edge } })`), and an app that sets none takes the
straight line in the theme's Lines. A theme that sets a `color` and no `kind` takes the app's kind in that colour:
that is how the built-ins carry their apps' colours without saying wave or line, so a built-in rides whatever edge the
app chose. An app that wants the wave says `theme: { edge: { kind: "wave" } }`.

The builder offers these as four choices: a wave with a crest, a straight line in a colour, a straight line plain, no
line. The built-ins carry their apps' colours alone: Night and lime's edge is lime, Datasheet's and Instrument's are Ocean, Cream and Warm night have none. An app that drew its own
edge in CSS before this (`--wave` keyed on `data-theme`) still wins, as its selector is stronger than `:root`; it can
drop that CSS now.

## Pairs, and Light, Device, Dark

An app names a light theme and a dark one (`defineApp`: `theme.light`, `theme.dark`; Paper and Night unless named), or
several pairs by name (`theme.pairs`). The header's look controls and the Menu offer Light, Device and Dark: the
pair's light theme, `"auto"` (the device's setting, followed live), the pair's dark theme. A pick of any other theme
(Ember, one of the reader's own) is outside the pairs and shows as neither.

## Text size and the reading font

`zoom` from 0.8 to 2 in steps of 0.1 (written as `body { zoom }`), and `read`, `serif` or `sans`. The header's A- and
A+ and the Menu's row change the size; `/theme` has the dial and the font.

## The contrast checks

A theme cannot be saved, kept from a link, or offered by an app unless every pairing passes; a primary reader has low
vision. The builder shows the failing ones as it goes.

| pairing | needs |
|---|---|
| Text on panels; text on the page; body text on panels | 7:1 |
| Quiet text on panels; quiet text on the page | 4.5:1 |
| Body text and text on a highlight | 4.5:1 |
| Brand on panels; brand on the page | 4.5:1 |
| Text and quiet text in the Menu | 4.5:1 |
| The Menu's mark for where you are | 3:1 |
| Footer text and footer quiet text on the footer | 4.5:1 |
| Warnings on panels; warnings on the page | 4.5:1 |
| Chart blue, ochre and teal (also the focus ring) on panels | 3:1 |

The edge's crest or line is decoration and is not checked.

## Where a theme lives

- **The reader's state** is one record: `{ pick, pair?, zoom, read, custom[] }`. `pick` is a theme id or `"auto"`;
  `custom` holds up to 12 of the reader's own. It is a fleet preference (`lib/prefs`, key `theme`): kept in this
  browser under the app's prefix. A pick this app does not offer (another app's own theme) is kept as it is and shows as this
  app's default until the reader picks again.
- **Before the app runs**, `index.html`'s first script paints the CSS kept from the last visit (`<prefix>:theme-css`),
  so a dark theme never flashes light.
- **Validation.** Nothing reaches the page but six-digit hex colours, a zoom in range and one of two font words. A
  shared link and this browser's copy are both cleaned field by field (`cleanTheme`, `cleanState`);
  an unknown field is dropped, a bad value makes the theme fall back.

## Sharing

`/theme?t=<base64url JSON>` carries `{ n: name, c: { token: hex without # }, e?: edge }`, only the colours that differ
from Paper. Opening the link shows the theme at once (a preview, nothing kept) with Keep it and No thanks. A link is
untrusted input and goes through the same cleaning.

## What an app says

```ts
defineApp({
  theme: {
    default: "paper",            // or "auto", or one of extra
    extra: [myTheme],            // the app's own, offered beside the built-ins; one that fails the checks is dropped with a console error
    light: "paper", dark: "night",
    pairs: [{ name: "Oriole", light: "oriole-paper", dark: "oriole-night" }],
  },
});
```

An app's copy of a theme the kit has (the same id) gives way to the kit's, so `/theme` lists it once. An app's CSS
may key on `data-theme` for things the tokens do not reach, but new colours go through `TOKENS`, not around them.

## The built-ins

Thirteen, offered in every app:

| id | name | from | edge |
|---|---|---|---|
| `paper` | Paper | the kit | the app's (a line) |
| `night` | Night | the kit | the app's (a line) |
| `bold-light` | Bold light | the kit | the app's (a line) |
| `bold-dark` | Bold dark | the kit | the app's (a line) |
| `cyan`, `cyan-paper` | Cyan, Cyan paper | an app | the app's (a line) |
| `nightlime` | Night and lime | an app | the app's kind, in lime |
| `ember` | Ember | an app | the app's (a line) |
| `astro` | Black and yellow | an app | the app's (a line) |
| `datasheet`, `instrument` | Datasheet, Instrument | an app | the app's kind, in Ocean |
| `warm-paper`, `warm-night` | Cream, Warm night | an app (their own Menu colours too) | none |

 Look at a new theme at a phone's width before you keep it: the checks say a pairing is readable, not that a theme looks right.
