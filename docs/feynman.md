# Feynman diagrams

A Feynman diagram written as text, checked against the Standard Model's allowed vertices, and drawn as SVG. A diagram is a graph of lines and vertices, the coupling matrix is its parts list, and a
drawn diagram lights the cells it uses.

| Piece | File | What it is |
|---|---|---|
| The core | `src/widgets/feynman.js` (`feynman.d.ts`) | Parser, checker, derived values, layout, SVG. Plain JavaScript, no imports, no DOM. |
| The Standard Model | `src/widgets/feynman-sm.js` | The seventeen particles, the vertex table, the seven starter diagrams. The one copy of the table. |
| The element | `src/widgets/tc-feynman.js` | `<tc-feynman>`: text in, picture and words out, an event for the page. |
| In Markdown | `src/components/Markdown.tsx` | A fenced block marked `feynman` is drawn in place. |

## The text

One line of text for each line of the diagram, written in the direction of time. Vertices are named by use.

    Beta decay
    d       in -> a
    u       a -> out
    W-      a -> b
    e       b -> out
    ~nu_e   b -> out

- The first line that is not a diagram line is the diagram's name.
- A line is a particle, then where it starts and where it ends: `in` (an incoming line), `out` (an outgoing one),
  or a vertex's name. A line between two vertices is internal.
- The particles: `u d c s t b`, `e mu tau`, `nu_e nu_mu nu_tau`, `photon gluon W Z H`.
- `~` marks an antiparticle. `W-` is the antiparticle of `W+` (which is `W`); `e+`, `mu+` and `tau+` are `~e`, `~mu`
  and `~tau`.
- Two lines between the same two vertices make a loop.
- `at a 30 50` puts vertex `a` 30% across and 50% down, for an author who wants it somewhere else. With no `at` the
  diagram lays itself out.
- `#` starts a comment.
- A line in or out may end with a label of its own, one to four letters or digits: `e a -> out 2`. Labelled lines are
  set in their labels' order, top to bottom, on their side of the picture, and the label is drawn beside the free end.
  The vertices stay where the unlabelled picture puts them, so two outgoing labels swapped draw the crossed diagram. A
  label changes nothing the checker sees: the rules, the order, the loops, the cells and the amplitude are the same
  with or without one. A label on a line between two vertices, or the same label twice on one side, is a problem of
  the text (rule 0).

      The exchange pair, crossed
      e       in -> a    1
      e       a -> out   2
      e       in -> b    2
      e       b -> out   1
      photon  a -> b

## On a page

    import "@tinymachines/kit/widgets/tc-feynman.js";

    <tc-feynman>
    Electron scattering
    e       in -> a
    e       a -> out
    e       in -> b
    e       b -> out
    photon  a -> b
    </tc-feynman>

    <tc-feynman starter="beta-decay"></tc-feynman>    one of the seven starters
    <tc-feynman gallery></tc-feynman>                 the seven, with a control to choose

The element draws the diagram, says how many vertices and loops it has, and shows the amplitude in outline. A diagram
that breaks a rule is still drawn, with the vertex that broke it ringed and the rule said in words.

In a note shown by `components/Markdown`, a fenced block does the same, and the element is loaded only for a note
that has one:

    ```feynman
    Vacuum polarization
    photon  in -> a
    e       a -> b
    ~e      a -> b
    photon  b -> out
    ```

## Lighting a chart

Each time it draws, the element fires `tc-feynman` (it bubbles). Its detail:

| Field | What |
|---|---|
| `ok` | The text was read and no rule was broken. |
| `name` | The diagram's name. |
| `problems` | What was wrong: `rule` (0 the text, 1 to 5 the spec's rules), `code`, `vertex`, `message` in English, `data`. |
| `order`, `loops` | The number of vertices; internal lines less vertices plus one for each piece. |
| `amplitude` | `{ tex, text }`: the vertex couplings times one `1/(q² − m²)` for each internal line. Nothing is integrated. `null` when a rule is broken. |
| `cells` | The cells of the coupling matrix the diagram uses: `{ a, b, vertices, lines }`. |
| `diagram` | The graph: `lines` and `vertices`, as the spec writes them. |

A cell is a pair of particle ids. `vertices` are the vertices where the two meet; `lines` are the internal boson
lines that join them (the pair of matter particles at either end of a W, say). An exhibit lights them:

    chart.addEventListener("tc-feynman", (e) => {
      for (const c of e.detail.cells) light(c.a, c.b);
    });

The loop diagrams (two gluons to a Higgs, a Higgs to two photons) use no cell for the pair they join: gluon and
Higgs meet at no vertex. Those are the chart's ring cells, and `cells` does not invent them.

## The rules

1. Every vertex is in the vertex table, with three or four lines.
2. Every internal line ends on two vertices and every incoming or outgoing line on one.
3. Charge in equals charge out at every vertex.
4. Matter lines are continuous: an arrow in for every arrow out, for quarks and for leptons. A W may change which
   quark or lepton it is.
5. Colour does not end at a vertex. In this first version that is one check (a lone quark or gluon among colourless
   lines); the vertex table and rule 4 for quarks carry the rest. A check of colour line by line needs colours
   written on the lines, which the text has no place for yet.

## The vertex table

`SM.vertices` in `feynman-sm.js`, made from the spec's short list and nothing else:

- Matter with a boson: any charged particle with a photon; any quark with a gluon; any matter particle with a Z; an
  up-type and a down-type quark with a W; a charged lepton and its own neutrino with a W; any massive matter
  particle with a Higgs.
- Bosons with each other: three gluons, four gluons; W W photon, W W Z; W W W W, W W Z Z, W W photon photon,
  W W Z photon; H W W, H Z Z, H H W W, H H Z Z; three Higgs, four Higgs.

A vertex is kept with every line arriving: a line that leaves is its antiparticle arriving. Each carries its
coupling as a size (no factor of i, no spin or colour structure), as TeX and as text.

`coupled(a, b)` reads the coupling matrix off the table: whether some vertex has both particles, and which bosons
both meet. An app's chart can be made from it, so there is one copy of who couples to whom.

The checker takes the table as a "theory" (`check(diagram, theory)`), so a smaller one (electrons and photons only)
or a made-up one can be passed in its place.

## From a script

    import { read } from "@tinymachines/kit/widgets/feynman.js";
    import { SM } from "@tinymachines/kit/widgets/feynman-sm.js";

    const r = read(text, SM);   // { ok, name, diagram, problems, order, loops, cells, amplitude, svg }

`parse`, `check`, `derive`, `layout` and `draw` are exported one by one. A page that sets `r.svg` itself adds the
exported `CSS`.

The picture is a scene on the kit's vector layer (`widgets/vector/scene.js`,
`docs/vector.md`). `sceneOf(diagram, SM, { problems })` gives it, and `draw()` is `toSVG(sceneOf(...))`. The same
scene goes onto a page as nodes (`toNodes`) or out as coordinates (`toPoints`), so a check can ask where each mark
is without reading SVG. Moving onto the layer changed no picture: the test holds 35 of them byte for byte to the
fixture taken before (`test/fixtures/feynman-pictures.json`). Then the names' widths came from the layer's
`measure()` in place of a table typed in by hand, and nine names moved by a tenth of a pixel.

## The type, and a picture that stands alone

The picture is set in IBM Plex everywhere it is drawn:
- the particle names are in Plex Serif italic;
- their generation and charge are in Plex Serif upright;
- the labels on lines in and out are in Plex Sans 600.

`CSS` names these faces first. The layout measures each name by Plex Serif's own widths (the vector layer's
`measure()`), so the name is centred and the bar over an antiparticle spans it.

The words around the picture (its name, the facts, the amplitude's heading, the problems) take the page's family.
They read like the rest of the page, and a page with its own type need not override anything.

**On a page.** The kit's `base.css` declares the six faces (`src/fonts/plex/`, OFL), served from the app's own origin.
Nothing comes from another host.

**An SVG file.** A picture opened alone has no page to ask for its type, so it carries the faces:

    import { readFileSync } from "node:fs";
    import { plexFaces } from "@tinymachines/kit/lib/plex";
    import { CSS, read } from "@tinymachines/kit/widgets/feynman.js";

    const font = (f) => readFileSync(new URL(import.meta.resolve(`@tinymachines/kit/fonts/plex/${f}`)));
    const r = read(text, SM);
    const svg = r.svg.replace(/^<svg[^>]*>/, (open) => `${open}<style>${plexFaces(font)}${CSS}</style>`);

`plexFaces(read, faces)` gives `@font-face` rules with the woff2 files inside as `data:` URIs. By default it gives the
three faces a Feynman picture uses (`FEYNMAN_FACES`), about 120 KB. The kit reads no file itself: the caller passes
`read`.

**A PNG.** resvg reads TTF and OTF, not woff2. The same six faces are beside the woff2 as TTF, each naming its family
and style, so resvg finds "IBM Plex Sans" at 600:

    new Resvg(svg, { font: { fontFiles: Object.values(FACES).map((f) => fileURLToPath(import.meta.resolve(`@tinymachines/kit/fonts/plex/${f.ttf}`))),
      loadSystemFonts: false, serifFamily: "IBM Plex Serif", sansSerifFamily: "IBM Plex Sans" } });The files are cut from IBM's releases to the characters the kit draws.

**The seventh face, Plex Math**. The six lack a few signs a diagram sets: `⟩` and `⁻` in all six, and Greek in Mono
(`MATH_SIGNS` in `lib/plex` lists them, and the kit's test holds that Plex Math has each one). Plex Math is cut to its
signs alone (Greek, primes, super- and subscripts, arrows, operators, angle brackets; about 36 KB as woff2) and named
after Plex in a font list, as `"IBM Plex Mono", "IBM Plex Math", ...`. A browser takes from it only the glyphs the
face before it lacks, and so does resvg once its TTF is among `fontFiles` (`Object.values(FACES)` above includes it):
`|0⟩` set in Mono draws its bracket from Plex Math on a page and in a PNG alike. A picture that stands alone and sets
one of these signs passes `"math"` among the faces to `plexFaces`. The Feynman picture sets none of them, so
`FEYNMAN_FACES` does not change.

## Not in this version

- Free build (join particles at a point and be told whether the vertex is allowed).
- Bound states, neutrino oscillation, gravity and the integration of loops, as the spec leaves out.
- The symmetry factor of a diagram, and the sign between diagrams.

## Names of particles

`label(theory, id, anti)` writes a particle as plain text: `e⁻`, `ū`, `ν̄ₑ`, `W⁺`. Unicode has a subscript e and no
subscript μ or τ, so plain text writes the muon and tau neutrinos `νμ` and `ντ` (before v0.3.203 it wrote `νᵤ` and
`νₜ`, a u and a t). Where the words go into HTML, use the real subscript:

- `labelHTML(theory, id, anti)`: one particle as HTML, `ν<sub>μ</sub>`.
- `withSubscripts(text)`: a sentence made with `label()` (a step of a played diagram, a problem's words) as escaped
  HTML, with every neutrino's generation in a `<sub>`.

The drawing sets the generation as a lowered `<tspan>`, and `<tc-feynman>` says its problems with `withSubscripts`.

