# The Menu and the roller

An app gives one definition of its Menu. It is drawn flat, as a plain menu (the default), or as a roller, a wheel of button rows.

| Piece | Where |
|---|---|
| The Menu's one definition, its looks, the standard wheel and overrides (plain data, pure functions) | `src/lib/menu.ts` |
| The wheel's feel, the reader's look and feel as preferences, the read-out | `src/lib/roller.ts` |
| The roller widget: a thumbwheel of button rows | `src/components/Roller.tsx` |
| The Menu's roller look: the app's rows on the wheel, in the header's corner | `src/components/MenuRoller.tsx` |
| Where the header picks the look | `src/components/SiteHeader.tsx` |
| Its styles (tokens only) | `src/styles/base.css`, `.rl` and `.menu-roller` |

## The Menu

An app already defines its Menu: `doors` (its groups and their pages), `menu.useKeys` and `menu.usePinned`, and the
header's three buttons (the app pad's, the theme mode's, the Menu's). `lib/menu` reads these as one definition
(`menuDefinition`) and adds how it is drawn, the **look**:

- **flat**: the header's buttons side by side and the Menu (Doors) as they always were. The default. An app that says
  nothing of its look is flat.
- **roller**: the same three buttons on the first face of a thumbwheel in the header's corner, in place of them (not
  beside them), with more faces under it. The Menu still opens from its own button, on the wheel.

```ts
// src/app.config.ts
menu: { look: "roller" },                       // the look a new reader sees; flat when unsaid
menu: { looks: ["flat", "roller"] },            // stay flat, and let a reader pick the roller
menu: { look: "roller", looks: ["roller"] },    // the roller, with no choice
```

`looks` unsaid is both when `look` is "roller", else flat alone, so an app that says nothing offers no choice.

**The reader's pick** is a preference of the app's own in the kit's store (`lib/prefs`): kept in this browser. It is
set on the kit's **Widgets** page, which also sets how the roller feels. A pick the app does not offer is not taken.

`frame.header.corner` lays out the flat look's corner. Where the look is the roller, the kit's wheel is drawn
there instead.

## The roller widget

`components/Roller`, lifted from an app's prototype with its behaviour kept:

```tsx
<Roller label="Header controls" remember={key("roller")} say={(name, i, n) => `${name}, ${i} of ${n}`} cols={3}
  faces={[{ id: "buttons", name: "Buttons", cells: <>…three buttons…</> }, …]} />
```

- One row of real buttons or links on each face. A swipe up or down on them rolls one face, with a detent and a snap; a
  tap still presses the button under the thumb, and a roll never does. A mouse rolls it with the wheel or a drag.
- **Keyboard and screen reader:** the pips at its end are a vertical slider named by `label`, its value the face in
  words (`say`: "Text size, 2 of 4"). Up and Down roll it, Home and End go to the ends, from the slider or from a button
  on the drum; the focus goes with the thumb to the same place on the new face. Only the face that is up can be pressed
  or reached by Tab: the others are `inert`.
- **Motion:** a small settle when the wheel is first drawn and on each new page (`nudge`), once. With reduced motion
  asked for there is no settle and nothing turns: the faces swap.
- **Size:** it never changes size, so nothing beside it moves. `cols` cells wide (three unless said; a cell with
  `.rl-wide` takes two), whatever the number of faces. The face last used is kept under `remember`.
- Colours are kit tokens (`--c1`, `--sheet`, `--ink`, `--c3` for the focus ring), so every theme carries it.

The zoo shows it on its own (`/zoo`, "Roller").

## The standard wheel, and what an app changes

The kit ships one layout, `ROLLER_STANDARD`, so an app gets the standard wheel by naming the look:

| Face | Cells |
|---|---|
| `buttons` | `apps`, `mode`, `menu`: the header's three buttons |
| `size` | `smaller`, `percent` (a press back to the app's own size), `larger` |
| `help` | `explain` (two cells wide), `count`: the glossary helper (docs/glossary.md) |
| `macros` | `{ app: "an app" }`, `{ app: "an app" }`, `{ app: "an app" }` |

A face whose cells the app cannot fill is not drawn: no `glossary` in the config, no help face; no registry in the
build, or none of the apps in it, no Macros face. An app with no app pad keeps the pad's place, off, so the other two
buttons stay where the thumb knows them.

**An override says only what differs** (`menu.roller`):

```ts
menu: { look: "roller", roller: {
  rows: {
    help: false,                                            // leave a face out
    macros: [{ app: "hazel" }, { macro: "lab.next" }],     // a face's cells, in place of the standard's
    tools: [{ macro: "capture", set: "ar" }],               // a face of the app's own, after the standard's
  },
  order: ["macros", "buttons"],                             // these first; the rest keep their places after
} },
```

The kit checks it as the app starts (`resolveRoller`): a cell it does not draw, a face wider than four cells, no face
with `menu`, an order naming a face that is not there. The reason is said on the console, which fails the app's check,
and the Menu stays flat, so a reader's page is never lost to a mistake.

## The Macros row

A macro cell is an action, from config, never from the widget:

- `{ app: "<id>" }`: a jump to that app of the kit's registry, drawn with its mark. The name, the address and the mark
  come from the build's own `/fleet.json` and `/fleet/<id>.svg` (`lib/fleet`), which `kit check` and `kit site` copy in where
  `fleet` in `src/services.js` names a registry. This copy names none, so the row holds only an app's own macros.
- `{ macro: "<id>", set?: "<set>" }`: one of the app's own macros (`lib/macros`, `defineMacros`): its icon, or its label.
  A macro not registered is left out.

## Not covered

- The Menu's panel (Doors) itself has one look: the roller look changes the header's corner, not the panel.
- The Macros row's marks are the build's copy: an app's new mark shows on the others at their next build.
- Phones and Safari: the kit's lift is checked in headless Chrome only (no device was used here).
