// Flow diagrams (widgets/flow-diagram.js): the text read into boxes, arrows and keys, what cannot be read named by
// its line, and the drawing made with the diagrams' shapes, dashed where the text says. The room listener's audio
// pipeline is the example.
import { describe, expect, test } from "bun:test";
import { CSS, GRID, parse, read, sceneOf } from "../src/widgets/flow-diagram.js";
import { pen } from "../src/widgets/shapes.js";

const ROOM = `Room listener: audio pipeline
box doa   0 0 Direction of arrival | GCC-PHAT (dashed)
box beam  0 2 Beamform | toward one talker (dashed)
box mic   1 0 Mic or mic array
box base  1 1 Room baseline | noise floor
box vad   1 2 Voice activity gate
box noise 1 3 Steady-noise removal | spectral subtraction / Wiener
box echo  1 4 Echo reduction | WPE, optional
box loud  1 5 Loudness normalize | RMS / LUFS
box feat  1 6 Log-mel features | + CMVN
box emb   1 7 Speaker embedding | tinygrad, ECAPA-style
box match 1 8 Match by cosine | + score normalization
box drop  2 4 Drop | noise, music, crosstalk
box stt   2 5 Speech to text | the judge
box keep  2 6 Keep the segment | for fingerprinting
mic -> base
base -> vad
vad -> noise
noise -> echo
echo -> loud
loud -> feat
feat -> emb
emb -> match
loud -> stt
stt -> keep : confident words
stt -> drop : no text
mic --> doa   # only with two or more mics
doa --> beam
beam --> noise
key Dashed: only with two or more microphones.`;

type Item = { class?: string; text?: string; data?: Record<string, string>; g?: Item[] };
const flat = (items: Item[]): Item[] => items.flatMap((i) => [i, ...flat(i.g ?? [])]);

describe("the text", () => {
  test("boxes, arrows, keys and the name are read", () => {
    const { flow, problems } = parse(ROOM);
    expect(problems).toEqual([]);
    expect(flow.name).toBe("Room listener: audio pipeline");
    expect(flow.boxes.length).toBe(14);
    expect(flow.arrows.length).toBe(14);
    expect(flow.keys).toEqual(["Dashed: only with two or more microphones."]);
    expect(flow.boxes[0]).toEqual({ id: "doa", col: 0, row: 0, name: "Direction of arrival", sub: "GCC-PHAT", dashed: true });
    expect(flow.arrows.find((a) => a.from === "stt" && a.to === "keep")).toEqual({ from: "stt", to: "keep", dashed: false, label: "confident words" });
    expect(flow.arrows.filter((a) => a.dashed).map((a) => `${a.from}-${a.to}`)).toEqual(["mic-doa", "doa-beam", "beam-noise"]);
  });
  test("what cannot be read is named, by its line or its box", () => {
    expect(parse("A name\nbox a 0 0 A\nbox a 1 0 Again\nbox b 0 0 Here too\na -> nowhere\nwhat is this\nbox c x 1 C").problems).toEqual([
      "line 6: not a box, an arrow or a key: what is this",
      'line 7: a box is "box", its id, its column, its row and its name: box c x 1 C',
      "box a is named twice",
      "box b is in the same place as box a (column 0, row 0)",
      "an arrow names nowhere, which is not a box",
    ]);
    expect(parse("Only a name").problems).toEqual(["there is no box: a box is written as box, its id, its column, its row and its name"]);
  });
  test("with a problem there is no picture", () => {
    const r = read("A\nbox a 0 0 A\na -> b");
    expect(r.ok).toBe(false);
    expect(r.svg).toBe("");
  });
});

describe("the drawing", () => {
  const scene = sceneOf(parse(ROOM).flow), all = flat(scene.items as Item[]);
  test("its size from the grid: three columns, nine rows and the key", () => {
    expect(scene.w).toBe(GRID.pad * 2 + 2 * GRID.col + GRID.w);
    expect(scene.h).toBe(GRID.pad + 8 * GRID.row + GRID.h + GRID.pad + GRID.key - 4 + GRID.pad - 4);
    expect(scene.label).toStartWith("Room listener: audio pipeline: Direction of arrival, Beamform, Mic or mic array");
  });
  test("each box and arrow is there, findable, and dashed where the text says", () => {
    expect(all.filter((i) => i.data?.node).length).toBe(14);
    const lines = all.filter((i) => /\bconnector\b/.test(i.class ?? ""));
    expect(lines.length).toBe(14);
    expect(lines.filter((i) => /\bdashed\b/.test(i.class ?? "")).map((i) => `${i.data!.from}-${i.data!.to}`)).toEqual(["mic-doa", "doa-beam", "beam-noise"]);
    expect(all.filter((i) => i.data?.node && /\bdashed\b/.test(i.class ?? "")).map((i) => i.data!.node)).toEqual(["doa", "beam"]);
  });
  test("the words on the arrows and the key are written", () => {
    const words = all.map((i) => i.text).filter(Boolean);
    for (const w of ["confident words", "no text", "Dashed: only with two or more microphones.", "Speech to text", "the judge"]) expect(words).toContain(w);
  });
  test("the SVG carries no styles, so the page's theme colours it; the CSS has the dashed line", () => {
    const r = read(ROOM);
    expect(r.ok).toBe(true);
    expect(r.svg).toStartWith('<svg class="fd md flow"');
    expect(r.svg).not.toContain("<style>");
    expect(CSS).toContain(".dashed");
  });
});

test("a connector may be dashed (shapes.js, v0.3.317), and is not unless asked", () => {
  const p = pen(), a = { x: 0, y: 0, w: 100, h: 40 }, b = { x: 0, y: 100, w: 100, h: 40 };
  p.connector(a, b);
  p.connector(a, b, { dashed: true });
  expect(p.back.map((i) => (i as Item).class).filter((c) => c !== "arrow")).toEqual(["ln connector", "ln connector dashed"]);
});
