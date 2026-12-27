# The diagrams' shapes

`src/widgets/shapes.js` (`.d.ts`): the shapes the model diagram drew with, made shared, so the hardware
diagram (and any notation after it) draws with the same ones. Each shape is items of a
scene on the vector layer (`docs/vector.md`), plain JavaScript with no DOM. Tests: `test/shapes.test.ts`.

    import { CSS, pen } from "@tinymachines/kit/widgets/shapes.js";
    const p = pen({ weights: "" });
    p.box(195, 120, 200, 60, "RTX 3060", { glyph: "gpu", status: "busy" });
    p.meter(110, 160, 170, 3.9, 12, { label: "3.9 of 12 GB" });
    const scene = { w: 390, h: 200, class: "fd md", items: [{ g: [...p.back, ...p.front] }] };

`back` is drawn first (lines, plates), `front` over it (boxes, words, marks). `CSS` colours them from the page's
tokens; a file puts it in with `toSVG(scene, { css: CSS, theme })`.

| Shape | Call | What |
|---|---|---|
| Name, note | `text(t, x, y, anchor, on, width)`, `small(...)` | Sans 600 at 16, Sans at 13. With a width, cut to fit it with "…" (`fit`) |
| Box | `box(x, foot, w, h, label, { fill, r, sub, glyph, data, id, status, dashed })` | Centred on x, its foot at y; its top comes back. Its name is cut to fit. `glyph`: a name in `GLYPHS` or a path. `status`: a mark and a word at its foot |
| Plate | `plate(x, y, w, h, times, r, { dashed, id, data })` | What holds others; a second card behind when it repeats. Dashed for a session |
| Circle, bar, pill | `circle(x, y, "+")`, `bar(x, y, label)`, `pill(x, y, label)` | An add or a gate; parts joined; what goes in and out |
| Line, arrow, hatch | `line(...pts)`, `arrow(...pts)`, `hatch(x, y, w, h)` | Hatching is frozen weights, told apart with no colour |
| Meter | `meter(x, foot, w, value, total, { label, id })` | A track filled by value's share of total (past it full, below 0 empty), its words over it. `id` goes on the fill |
| Status | `status(x, y, state, word)` | busy ●, idle ○, waiting ○ with a hand, failed ✕, and its word: a shape each, never colour alone. Also any of the pen's own states ("States of a page's own"). Any other state throws |
| Mark | `mark(cx, cy, state)` | A state's mark alone, its middle at (cx, cy), with no word |
| Legend | `legend(x, y, width, entries, { gap, line, id })` | Each state's mark with its word, left to right from (x, y), on a new line when the next would pass the width. An entry is a state, or `[state, word]`. The last baseline comes back |
| Button | `button(draw, { label, id, data, expanded, pressed, class })` | What `draw()` puts in front becomes one button: `role="button"`, a tab stop, its name for a reader, and its state when given. "A button in a drawing", below |
| Connector | `connector(a, b, { label, rail, end, id, data })` | A line between two boxes (`{ x, y, w, h }`): straight where they face each other, else bent once; with `rail`, out of each box's side and along that x. Its words beside its longest leg, or turned along the rail |
| Link | `link(href, draw, { label, id })` | What `draw()` puts in front becomes one `<a href>`, named for a reader by `label` |
| Node | `node(x, y, r, { filled, label, id, data })` | A plain round point: a sketch's neuron, a graph's node, a data point. Open, or filled; a note under it |
| Cells | `cells(x, y, cols, rows, size, levels, { gap, window, id })` | A grid from its top left: pixels, a spectrogram, noise going to a picture. Each level 0 to 1, row by row, is one of five shades of the words' colour (`s0` an empty cell, `s4` solid), so a level is told by how dark it is, never by colour. `window: [col, row, cols, rows]` rings cells with a heavier edge. Gives its foot |
| Curve | `curve(a, b, { bend, end, dashed, id })` | A line bowed by `bend` times the distance from a to b, to the left of the way from a to b, right when negative: an attention fan, a step fed back, a jump. `end`: an arrowhead at b. Gives its middle |

`GLYPHS`: `embed`, `block`, `attn`, `ffn`, `head` (the model's), `machine`, `gpu`, `session` (the hardware's).
`STATUS` lists the four states. `wide(text, size, face)` is a text's width in Plex.

## States of a page's own

The four states say what a thing is doing. A page with other states (a plan's steps: planned, ready, waiting, running,
done, not taken) names them, each with a shape and a colour:

    import { CSS, pen, stateCSS, legendOf } from "@tinymachines/kit/widgets/shapes.js";
    const STATES = {
      planned: { shape: "square", colour: "#7d5bd0" },
      ready: { shape: "diamond", colour: "#2f6fde", fill: true },
      running: { shape: "triangle", colour: "#8a6400", fill: "#f4c542" },
      done: { shape: "circle", colour: "#1f8a70", fill: true },
      "not taken": { shape: "cross", colour: "#7a808a" },
    };
    const p = pen({ states: STATES });
    p.status(20, 40, "running", "en marcha");          // its mark, then the word given
    p.box(195, 120, 200, 54, "E5: split", { status: "done" });
    const css = CSS + stateCSS(STATES);                // the shapes' styles, then the states' colours

- **shape** is one of `MARKS`: `circle`, `clock`, `cross`, `square`, `diamond`, `triangle`, `tick`, `bar`. Each mark is
  one path about 11 across, classed `status mark mark-<shape> st-<name>` with `data-status` the state's name.
- **colour** is a CSS colour. It is the fallback of the state's token, `--st-<name>` (a name's spaces are `-`:
  `--st-not-taken`), so a page or a theme may set the token and a file with no page gets the colour.
- **fill**: `true` fills the mark with its colour; a colour of its own fills it with that (`--st-<name>-fill`).
- **No two states may look alike**, a shape filled the same way: `pen` and `stateCSS` throw, naming the two. A square
  and a filled square are two looks. So colour is never the only sign of a state.
- A state with no colour is drawn in the words' colour.
- The four of doing stay as they were beside a page's own. A page's state named as one of them (its own `waiting`)
  is the page's.

`stateCSS(states, scope)` gives the rules, under the drawing's class (`.md` unless `scope` says another).

### A legend

`legendOf(entries, { width, states, label, id })` is a drawing of its own: the marks with their words in rows as wide as
`width` allows, each entry a group with `data-legend` and the id `<id>-<name>`. `entries` are states, or `[state,
word]` pairs for words in the page's language. The pen's `legend(x, y, width, entries)` puts the same into a drawing
at a place. The marks are the ones the drawing uses, so a legend cannot say another shape or colour.

## A button in a drawing

    p.button(() => { p.box(cx, foot, 44, 54, ""); p.front.push({ class: "chev", path: "..." }); },
      { id: "fold-e4", data: { fold: "e4" }, expanded: true, label: "Hide the 2 steps under E4" });

What `draw()` draws becomes one group: `role="button"`, `tabindex="0"`, `aria-label`, and `aria-expanded` or
`aria-pressed` when given (true or false). Tab reaches it in the order it is drawn. The shapes' CSS gives it a pointer
and, when the keyboard is on it, a ring and a heavier edge on its box.

A page hears it with the vector layer's `onPress(root, (button) => ...)` (`docs/vector.md`): a click, Enter or space.
Draw the scene once and `patch` it after, so the button a press changed is the same node and the keyboard stays on it.
Make it at least 44 by 44 on the page, as any button: a drawing its page scales down shrinks its buttons with it, so
draw for the room there is (the kit's check measures a button in a drawing as it does any other).

The widget bench has all three to try; the example's check holds them (step 4b0y).
