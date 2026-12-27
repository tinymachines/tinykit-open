# The vector layer

One drawing, three ways out. A drawing before it is drawn is a **scene**: plain JSON, small enough to write by hand
and to send. The same scene becomes live SVG nodes on a page, SVG as text with no DOM (a file, a server's picture, and
through resvg a PNG), or plain coordinates.

In the kit, as `widgets/vector/`: `scene.js` (the layer), `metrics.js` (Plex's widths) and `same.js` (two pictures
compared), each with its `.d.ts`. It was proved first in TinyKit (`extensions/vector/`), where its five diagram cells
moved onto it one at a time, each held picture for picture to what it drew before. TinyKit keeps a copy held equal to
the kit's byte for byte, since its extensions import nothing from the kit.

    import { toSVG, toNodes, toPoints, measure } from "@tinymachines/kit/widgets/vector/scene.js";

## A scene

```json
{ "w": 360, "h": 120, "class": "dg-panel", "size": true, "hidden": true,
  "items": [
    { "defs": [ { "marker": [ { "path": "M0,0L10,5L0,10z" } ], "id": "tip", "box": "0 0 10 10", "ref": [9, 5], "mark": [12, 12], "orient": "auto-start-reverse" } ] },
    { "g": [ { "line": [74, 98, 266, 98] }, { "text": "g", "class": "dg-name", "x": 66, "y": 103, "anchor": "end", "face": "sans-600", "size": 15 } ], "class": "dg-level" },
    { "path": "M147,98L147,28", "end": "tip", "class": "probe" },
    { "text": [ "ν", { "t": "e", "shift": "sub" } ], "at": [140, 60], "turn": -90, "nudge": [0, -7], "anchor": "middle", "face": "mono", "size": 12 },
    { "raster": { "box": [0, 0, 1, 1], "cols": 220, "rows": 220, "values": [], "ramp": { "plus": ["--brand", "#2f55a4"], "minus": ["--c2", "#b8741a"], "ground": ["--ground", "#f6f7f9"] } } }
  ] }
```

- **Coordinates:** y down, one unit a pixel at 1x, as SVG's viewBox (`0 0 w h`).
- **The root** says what it is: `class`; `label` (an image with that name for a reader); `hidden` (no name, hidden from
  a reader); `size` (width and height as well as the viewBox); `aspect` (preserveAspectRatio); `style`.
- **An item's kind** is the one key it has: `g`, `a`, `defs`, `marker`, `clip`, `line`, `path`, `circle`, `ellipse`,
  `rect` (`[x, y, w, h]`, `r` for round corners, a null x or y left out), `polyline`, `text`, `raster`.
- **A link** is `{ "a": [items], "href": "/runs/s61" }`: a group a press goes through, written `<a href>` in a file
  and on a page, its marks counted by `toPoints` as a group's are. Give it `aria: { label }` to name it for a reader.
  With no `href` it is the same element and no link, so a part that is a link only some of the time keeps its node;
  give it a `class`, since a page's styles take an `a` with no class for a link in running text.
- **Every item** may carry `class`, `id`, `data` (written as `data-*`), `aria`, `clipTo` and `end` (a clip path and an
  end marker by id), `style`, and its transform: `at` (translate), `turn` (degrees, about `pivot`), `scale`, then
  `nudge` (translate again, in the turned frame). This is what a rig needs, and what a label along a line needs.
- **Colour is by class and the page's tokens** (`--ink`, `--brand` ...), never by value in the scene. A page's CSS
  colours it; a file carries the kind's CSS with each token put as a theme's colour (`toSVG`'s `css` and `theme`).
- **Text is runs:** a string, or `{ t, class, shift: "sub" | "sup", bar, dy, size, face }`. A run with a class, a
  shift or a `dy` is a `<tspan>`. `face` and `size` (on the item, and on a run as a share of the item's) are for
  measuring; on a page the class sets the type.
- **A raster** is a grid of values, row by row from the top, and a ramp of three tokens with fallbacks. The one ramp in
  v1 is signed: from the ground colour toward `plus` where a value is positive and `minus` where it is negative, by the
  square root of its share of the largest. On a page it is painted into a canvas under the picture; in a file it is a
  PNG inside it.

## The three outputs

| Call | Gives | DOM? |
|---|---|---|
| `toNodes(scene, doc, ids)` | the `<svg>`, every item made by the DOM. A raster is left out: `paint(canvas, raster)` fills a canvas the caller puts under it. `ids` (a Map) gets each item's node by its `id`, so an animator moves one transform and never builds again | yes |
| `toSVG(scene, opts)` | SVG as text. `css` and `theme` put the kind's styles inside, tokens as colours; `fonts` puts `@font-face` rules first (the kit's `plexFaces()`); `zlib` deflates a raster's PNG (`node:zlib`'s `deflateSync`; without it the PNG is stored, not compressed); `colours` gives a raster's token colours; `rasters: false` leaves rasters out, as a page does | no |
| `toPoints(scene)` | one entry a mark (`kind`, `id`, `class`, `points`), every group's transform applied; a circle's centre and radii; a text's measured box; a raster's box | no |

Both drawing outputs write every attribute from one function (`attrsOf`), so a number is written as JavaScript writes
it in both, and a page and a file get the same picture.

### Updated in place

`patch(scene, ids, { doc, svg })` sets the nodes `toNodes` made (through `ids`) from a newer scene. It touches only
what differs:

- **Attributes.** One that differs is set; one the item no longer has is taken off.
- **A text.** The text node it has is given the new words. A node that already says them is not touched. Only a text
  whose runs are of another shape (a subscript came or went) is filled again.
- **A group or a link.** Each item inside it keeps its node: by its `id`, or, with no id, by its place among the
  others with no id when it is the same element. An item with no node is built; a node with no item is taken out and
  its id forgotten; nodes are moved only when their order changed.
- **Another kind.** An item whose kind changed (a circle now a path) is put in place of its node.

Given `svg`, the root's attributes are set too. An item with no id that is not inside one with an id is left as it is,
and so is a node whose item is gone from the top of the scene: give the scene's outer group an id and all of it is
kept up to date.

It gives the ids whose nodes changed, in themselves or inside, the outer before the inner (`["hardware-all",
"gpu-lab-0", "gpu-lab-0-job"]`), and `[]` when nothing did. So a page that hears a log makes a new scene at each line
and gives it to `patch`: a new step is one text node's words, and every other node is the node it was
(`test/vector.test.ts` counts the writes).

### A tab stop, and a press

An item's `tab` is its `tabindex` (`tab: 0` puts it in the keyboard's order; `-1` lets a script put the focus on it).
With `aria: { role: "button", label }` a group is a button; the diagrams' pen makes one (`button()`,
`docs/diagram-shapes.md`).

`onPress(root, fn)` tells the page of a press on any element with `role="button"` inside `root`: `fn(button, event)`
for a click on it or inside it, and for Enter or space while the keyboard is on it. Space does not scroll the page, a
key held down counts once, and a button with `aria-disabled="true"` is left out. It listens on `root`, so buttons that
`patch` puts in later are heard with no more wiring. It gives a function that stops it.

### Cut to fit

`fit(text, width, { face, size })` is the text whole when it fits, else cut and ended with "…" so it fits, at a space
when one is near the end; "" when not even "…" fits. It measures as `measure` does, from Plex's widths.

`wrap(text, widths, { face, size })` puts a label on several lines, one width a line: whole words on each,
and what is left cut onto the last with "…". A line too narrow for the next word is left empty when the line after it
is wider (a card's first line, after its status), so the word goes there whole. It gives the lines, no more than there
are widths.

## Text, measured with no browser

`metrics.js` holds every character's advance width in each of the kit's seven IBM Plex faces (`serif`,
`serif-italic`, `sans`, `sans-600`, `mono`, `mono-600`, `math`), read from the kit's own font files.

- `measure(runs, { face, size })`: the width (each character's advance, no kerning; a sub- or superscript at 0.7 of
  the size), the ascent and descent, the faces used, and `missing`, the characters no face has.
- A character the face lacks is measured in Plex Math, as a browser and resvg draw it: the drawings' font lists name
  `"IBM Plex Math"` after Plex. Plex lacks `⟩` and `⁻` in every face, and Greek in Mono.
- `textBox(item)`: a text item's box by its anchor.
- `place(labels, marks, { within })`: labels moved off each other and off the marks. Each label gives its candidate
  places best first; each takes the first that touches nothing (the marks' lines and boxes, the labels placed before
  it, the edge), else the one that touches least. A label turned along a line gives its own frame, so lines are tested
  against the label as drawn and not its upright box.
- Not in v1: kerning (a small error on two letters), and scripts other than Latin and Greek. The pictures carry names
  and numbers; Japanese stays in the words around them.

## The same picture

`same.js` compares two pictures by their canonical form: one line an element or a run of text, its attributes in name
order, every number in an attribute to a tenth of a pixel, a style's declarations in order, the namespace dropped, a
rect's x or y of 0 the same as none. Anything else is a different picture. TinyKit's diagram picture fixture is held in
this form (TinyKit's `extensions/diagrams/README.md`, "Pictures, held").

## How it writes

Who an item is comes first (`id`, `class`, `data-*`), then where it is (its geometry, its transform), then how it is
drawn. The root's class comes before the namespace. An element with nothing in it is closed in place (`<path .../>`).
That is how the Feynman pictures were always written, so the drawing moved onto the layer with every picture the same
byte for byte (`docs/feynman.md`, "From a script").

## Files

| File | What |
|---|---|
| `widgets/vector/scene.js`, `.d.ts` | The layer: the outputs, the measures, the placing, the raster and its PNG. No import but `metrics.js`. |
| `widgets/vector/same.js`, `.d.ts` | Two pictures compared. |

Its tests are `test/vector.test.ts` (bun, no browser). TinyKit's check also holds `toNodes` to `toSVG` in Chrome, and
a measure to Chrome's own.

## What it does not do

Parse or draw SVG in general (only its own items); kern; shape scripts beyond Latin and Greek; animate (an animator
keeps its own loop and moves transforms through `ids`); output PDF; use a headless browser anywhere.

## On it

- The kit's Feynman drawing (`widgets/feynman.js`'s `sceneOf`).
- TinyKit's five diagram cells (`levels`, `spacetime`, `bench`, `bloch`, `orbital`).
- The model diagram and the hardware diagram, through the diagrams' shapes (`docs/diagram-shapes.md`); the hardware
  diagram is what `a`, `fit` and `patch` were made for.
- Not yet: the Cel Engine (`widgets/cel-engine.js`).
