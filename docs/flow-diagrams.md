# Flow diagrams

`src/widgets/flow-diagram.js` (`.d.ts`): boxes and arrows written as text, drawn with the diagrams' shapes
(`docs/diagram-shapes.md`) on the vector layer. Tests:
`test/flowdiagram.test.ts`.

## The text

One thing a line. A `#` starts a comment.

    Room listener: audio pipeline                 the first line that is not a box, an arrow or a key: the name
    box mic 1 0 Mic or mic array                  a box: its id, its column, its row (from 0), its name
    box noise 1 3 Steady-noise removal | Wiener   after " | ", a second, smaller line
    box doa 0 0 Direction of arrival (dashed)     "(dashed)" at the end: a dashed edge, for a step used only sometimes
    mic -> base                                   an arrow
    mic --> doa                                   a dashed arrow
    stt -> keep : confident words                 words on the arrow
    key Dashed: only with two or more mics.       a line of words under the drawing

Where a box goes is written, a column and a row, so the drawing reads the way it was meant. An arrow between boxes
that face each other is straight; any other is bent once (`connector` in `shapes.js`). What cannot be read is a problem
that names its line, or the box or arrow it is about: a box named twice, two boxes in one place, an arrow to a box
that is not there. With a problem there is no picture.

## In a note

A fenced block marked `flow` in the kit's Markdown (`components/Markdown.tsx`) is drawn in its place, as wide as the
column and never wider than its own size. It is never drawn smaller than 0.6 of its own size (`FLOW_LEAST`), so its
names stay about 10 px or more: past that a narrow screen scrolls it sideways, and the frame takes the keyboard. Its
problems, if any, are listed under the text.

## From code

    import { CSS, read } from "@tinymachines/kit/widgets/flow-diagram.js";
    const r = read(text);            // { ok, flow, problems, svg }
    // put CSS in the page once; the SVG carries no styles, so the page's theme colours it

`parse(text)` gives `{ flow, problems }`; `sceneOf(flow, { grid })` the scene, for a page that draws it its own way.
`GRID` is the spacing: a column's step 268 and a box's width 228, a row's step 84 and a box's height 54.

## Not yet

- **A layout from the arrows alone.** The places are written by hand. A layout that ranks the boxes from the arrows
  would spare that, at the cost of a drawing that moves when a box is added.
