// kit pick: the widget index held to the registry and to the shapes, the lookup held to giving the same bytes for the
// same question, and kit check's note held to saying, never failing. A widget added to the registry without its entry
// here fails, as does an entry that names a shape not in src/registry/shapes.ts, a field the widget does not have, or
// a rank two widgets share.
import { afterAll, describe as group, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { answerJson, NOTE_READS, pick, pickMain, pickNotes, specOf } from "../bin/pick";
import { WIDGETS, REGISTRY, type PropSpec, type PropType } from "../src/registry/index";
import { PICKS } from "../src/registry/pick";
import { FIELD_KINDS, FOOTPRINTS, SHAPES } from "../src/registry/shapes";

const root = join(import.meta.dir, "..");
const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
const KINDS = Object.keys(FIELD_KINDS);
const SHAPE_IDS = SHAPES.map((s) => s.id);
const ranked = (shape: string) => Object.entries(PICKS).flatMap(([n, e]) => e.fits.filter(([s]) => s === shape).map(([, r]) => [n, r] as const)).sort((a, b) => a[1] - b[1]);

/** where a contract's path leads, through lists ("rows[].k") and records ("snapshot.date"): the prop, and the record
 *  its items are (empty when they are not records). "text" is a word widget's words. */
function walk(name: string, path: string): { spec: PropSpec | "words"; fields: Readonly<Record<string, PropSpec>> } | null {
  const w = REGISTRY.get(name)!;
  if (path === "text") return w.children?.as === "text" ? { spec: "words", fields: {} } : null;
  let spec: PropSpec | undefined;
  let fields: Readonly<Record<string, PropSpec>> = w.props;
  for (const part of path.split(".")) {
    const [key, ...lists] = part.split("[]");
    spec = fields[key!];
    if (!spec) return null;
    let t: PropType = spec.type;
    for (let i = 0; i < lists.length; i++) { if (typeof t !== "object" || !("list" in t)) return null; t = t.list; }   // "rows[]": one list
    fields = typeof t === "object" && "record" in t ? t.record : {};
  }
  return spec ? { spec, fields } : null;
}

group("the shapes", () => {
  test("each is named in lower case with hyphens, once, and says what it is", () => {
    for (const s of SHAPES) { expect(s.id).toMatch(/^[a-z]+(-[a-z]+)*$/); expect(s.says.length).toBeGreaterThan(5); }
    expect(new Set(SHAPE_IDS).size).toBe(SHAPES.length);
  });
  test("every shape has a widget, and its ranks run 1, 2, 3 with no two the same", () => {
    for (const id of SHAPE_IDS) {
      const r = ranked(id);
      expect({ id, ranks: r.map(([, n]) => n) }).toEqual({ id, ranks: r.map((_, i) => i + 1) });
      expect(r.length).toBeGreaterThan(0);
    }
  });
  test("a shape two widgets could show says which one, naming each, the first-ranked first", () => {
    for (const s of SHAPES) {
      const r = ranked(s.id).map(([n]) => n);
      if (r.length < 2 && !s.which) continue;
      expect({ id: s.id, which: !!s.which }).toEqual({ id: s.id, which: true });
      const at = (n: string) => s.which!.indexOf(`\`${n}\``);
      expect({ id: s.id, unnamed: r.filter((n) => at(n) < 0) }).toEqual({ id: s.id, unnamed: [] });
      expect({ id: s.id, first: r.reduce((a, n) => (at(n) < at(a) ? n : a)) }).toEqual({ id: s.id, first: r[0]! });
    }
  });
  test("no em dash in what an agent reads", () => {
    const words = JSON.stringify([SHAPES, FIELD_KINDS, FOOTPRINTS, PICKS]);
    expect(words.includes("\u2014")).toBe(false);
  });
});

group("the index: an entry for every widget of the registry", () => {
  test("every registry widget has one, and none is for a widget the registry lacks", () => {
    const names = new Set(WIDGETS.map((w) => w.name)), entries = new Set(Object.keys(PICKS));
    expect({ missing: [...names].filter((n) => !entries.has(n)), extra: [...entries].filter((n) => !names.has(n)) }).toEqual({ missing: [], extra: [] });
  });
  for (const w of WIDGETS) {
    test(`${w.name}: its shapes, its data, its footprint, its limits and when to pick it`, () => {
      const e = PICKS[w.name]!;
      expect(e.fits.length).toBeGreaterThan(0);
      for (const [s, r] of e.fits) { expect(SHAPE_IDS).toContain(s); expect(Number.isInteger(r) && r >= 1).toBe(true); }
      expect(new Set(e.fits.map(([s]) => s)).size).toBe(e.fits.length);
      expect(Object.keys(FOOTPRINTS)).toContain(e.footprint);
      expect(e.when).toMatch(/^[A-Z"].{15,}[.]"?$/);
      for (const n of [e.most, e.least]) if (n !== undefined) expect(Number.isInteger(n) && n >= 1).toBe(true);
      if (e.most !== undefined && e.least !== undefined) expect(e.least).toBeLessThan(e.most);
      if (e.most !== undefined || e.least !== undefined) expect((e.of ?? "").length).toBeGreaterThan(0);
      // its data: each field a prop it has, of kinds in the closed list; or a child widget it may hold; or the kinds
      // of the page's own fields (a Table's columns); or, for a container, only the blocks it holds
      const f = e.data.fields ?? {};
      for (const [path, spec] of Object.entries(f)) {
        expect({ path, at: walk(w.name, path) === null ? "no such prop" : "a prop" }).toEqual({ path, at: "a prop" });
        for (const k of specOf(spec).kinds) expect(KINDS).toContain(k);
      }
      if (e.data.holds) { expect(w.children?.only ?? []).toContain(e.data.holds); expect(Object.keys(f)).toEqual([]); }
      for (const k of e.data.shows ?? []) expect(KINDS).toContain(k);
      if (!Object.keys(f).length && !e.data.holds && !e.data.shows) expect(w.children?.as).toBe("blocks");
      // every field the registry needs in a list the contract reads is in the contract (a needed list, by its fields)
      for (const list of new Set(Object.keys(f).filter((p) => p.includes("[]")).map((p) => p.slice(0, p.lastIndexOf("[]") + 2)))) {
        const needed = Object.entries(walk(w.name, list)!.fields).filter(([, s]) => s.required).map(([k]) => `${list}.${k}`);
        expect({ list, unnamed: needed.filter((k) => !(k in f) && !Object.keys(f).some((p) => p.startsWith(`${k}[]`))) }).toEqual({ list, unnamed: [] });
      }
    });
  }
});

group("kit pick: a table lookup, the same bytes every time", () => {
  const kit = (...a: string[]) => { const r = Bun.spawnSync(["bun", join(root, "bin/kit.ts"), "pick", ...a], { cwd: tmpdir() }); return { out: r.stdout.toString(), err: r.stderr.toString(), code: r.exitCode }; };
  test("the same question, asked twice by the command, prints the same bytes, and the JSON is the lookup's", () => {
    const q = ["choose-one", "--count", "6", "--fields", "title,id,number", "--json"];
    const a = kit(...q), b = kit(...q);
    expect(a.code).toBe(0);
    expect(a.out).toBe(b.out);
    expect(a.out).toBe(answerJson(pick("choose-one", { count: 6, fields: ["id", "title", "number"] })));
    expect(kit("events").out).toBe(kit("events").out);
    expect(kit("--list").out).toBe(pickMain(["--list"]).out);
  });
  test("with nothing asked, the shape's own ranks", () => {
    expect(pick("choose-one").widgets.map((w) => w.name)).toEqual(["Seg", "PillsOne", "Tiles"]);
    expect(pick("key-values").widgets.map((w) => w.name)).toEqual(["Facts", "Table"]);
    expect(pick("events").widgets.every((w) => w.fits)).toBe(true);
  });
  test("--count: a widget that crowds past it goes after those that fit, and says why", () => {
    const a = pick("choose-one", { count: 6 });
    expect(a.widgets.map((w) => w.name)).toEqual(["PillsOne", "Tiles", "Seg"]);
    expect(a.widgets[2]).toMatchObject({ fits: false, why: ["crowds past 4 choices"] });
    expect(pick("choose-one", { count: 9 }).widgets.map((w) => [w.name, w.fits])).toEqual([["PillsOne", true], ["Seg", false], ["Tiles", false]]);
    expect(pick("text-filter", { count: 4 }).widgets[0]).toMatchObject({ fits: false, why: ["pays from 10 items in the list"] });
  });
  test("--fields: one that needs a kind the data lacks goes after; of the rest, the one showing more of the data goes first", () => {
    const a = pick("events", { fields: ["title", "text"] });
    expect(a.widgets.map((w) => [w.name, w.fits])).toEqual([["Table", true], ["Items", true], ["Timeline", false]]);
    expect(a.widgets[2]!.why).toEqual(["needs time"]);
    expect(pick("tap-list", { fields: ["title", "picture", "link"] }).widgets[0]!.name).toBe("Cards");
    expect(pick("choose-one", { count: 3, fields: ["id", "title", "number"] }).widgets[0]!.name).toBe("PillsOne");
    expect(pick("choose-one", { count: 3, fields: ["id", "title"] }).widgets[0]!.name).toBe("Seg");
  });
  test("the text answer names each widget's data, footprint, limits and when to pick it", () => {
    const out = kit("choose-one", "--count", "6").out;
    expect(out.startsWith("kit pick choose-one: a choice of one\nfor 6 items\n\n1. PillsOne  (components/PillsOne; 2nd for this shape)\n")).toBe(true);
    expect(out).toContain("   data: options[].id id!, options[].label title!\n   takes a line or two on a phone; up to 4 choices, from 2 choices\n   does not fit: crowds past 4 choices\n");
  });
  test("a shape, a count or a field kind outside the closed lists is refused, saying what there is", () => {
    const s = kit("timeline-ish");
    expect(s.code).toBe(1);
    expect(s.out).toContain('kit pick: no shape "timeline-ish": the shapes are tap-list, rows,');
    expect(kit("events", "--fields", "title,colour").out).toContain('no field kind "colour"');
    expect(kit("events", "--count", "many").code).toBe(1);
    expect(kit("events", "rows").code).toBe(1);
  });
  test("--list names every shape, every field kind and every footprint", () => {
    const out = pickMain(["--list"]).out;
    for (const s of SHAPES) expect(out).toContain(`  ${s.id}`);
    for (const k of KINDS) expect(out).toContain(`  ${k}`);
    expect(JSON.parse(pickMain(["--list", "--json"]).out).shapes.length).toBe(SHAPES.length);
  });
});

group("kit check's note: a widget ranked below another for what the page file shows", () => {
  const app = (page: string) => {
    const dir = mkdtempSync(join(tmpdir(), "kit-pick-")); temps.push(dir);
    mkdirSync(join(dir, "src/pages"), { recursive: true }); mkdirSync(join(dir, "src/data"), { recursive: true });
    writeFileSync(join(dir, "src/data/things.ts"), "export const THINGS = [];\n");
    writeFileSync(join(dir, "src/pages/things.page.yaml"), `page:\n  path: /things\n  title: Things\n  description: D\ndata:\n  things: { static: things, export: THINGS }\nstate:\n  pick: { type: text }\nlayout:\n${page}`);
    return dir;
  };
  const opts = (n: number) => `[${Array.from({ length: n }, (_, i) => `{ id: o${i}, label: O${i} }`).join(", ")}]`;
  test("a two-column Table: Facts is first for a key-and-value sheet", () => {
    const r = pickNotes(app("  - widget: Table\n    rows: $data.things\n    key: id\n    cols:\n      - { head: Name, field: name }\n      - { head: Value, field: value }\n"));
    expect(r.notes).toEqual(["note src/pages/things.page.yaml:10: a Table of two columns shows a key-and-value sheet: one thing's facts (key-values); kit pick key-values puts Facts first and Table 2nd"]);
  });
  test("a Seg of six written-out choices: PillsOne is first, and Seg crowds; one of three says nothing", () => {
    const six = pickNotes(app(`  - widget: Seg\n    label: Pick\n    options: ${opts(6)}\n    value: $state.pick\n    on: { change: { set: { pick: $event } } }\n`));
    expect(six.notes).toEqual(["note src/pages/things.page.yaml:10: a Seg of 6 choices shows a choice of one (choose-one); kit pick choose-one --count 6 --fields id,title puts PillsOne first and Seg 3rd (crowds past 4 choices)"]);
    const three = pickNotes(app(`  - widget: Seg\n    label: Pick\n    options: ${opts(3)}\n    value: $state.pick\n    on: { change: { set: { pick: $event } } }\n`));
    expect({ notes: three.notes, read: three.read }).toEqual({ notes: [], read: 1 });
  });
  test("a list the page binds says nothing of its length, so it is not read; nor is a widget the note cannot read", () => {
    const r = pickNotes(app("  - widget: Seg\n    label: Pick\n    options: $data.things\n    value: $state.pick\n    on: { change: { set: { pick: $event } } }\n  - { widget: Note, text: Hello }\n"));
    expect(r).toEqual({ notes: [], read: 0, files: 1 });
    expect(NOTE_READS).toEqual(["Table", "Seg", "PillsOne", "Tiles", "TilesMany", "Pills", "Stats"]);
  });
  test("a page file that does not compile is the gen step's to say: the note passes over it", () => {
    expect(pickNotes(app("  - widget: Nope\n"))).toEqual({ notes: [], read: 0, files: 0 });
  });
  test("an app with no page files has nothing read", () => {
    const dir = mkdtempSync(join(tmpdir(), "kit-pick-")); temps.push(dir);
    expect(pickNotes(dir)).toEqual({ notes: [], read: 0, files: 0 });
  });
  test("kit check prints the note lines inside the page files' step, and nothing there adds to its failures", () => {
    const kit = readFileSync(join(root, "bin/kit.ts"), "utf8");
    const step = kit.slice(kit.indexOf('console.log("\\n== the app\'s page files'), kit.indexOf("// the glossary helper (docs/glossary.md)"));
    expect(step).toContain("pickNotes(process.cwd())");
    expect(step.slice(step.indexOf("pickNotes")).includes("fails")).toBe(false);
  });
});

test("nothing an app runs reads the index: nothing under src/ names it but the index itself", () => {
  const files: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx|js)$/.test(f)) files.push(p); } };
  walk(join(root, "src"));
  const naming = files.filter((p) => !p.includes("/src/registry/") && /registry\/(pick|shapes)["']/.test(readFileSync(p, "utf8"))).map((p) => p.slice(root.length + 1));
  expect(naming).toEqual([]);
  expect(readFileSync(join(root, "src/registry/index.ts"), "utf8")).not.toMatch(/from "\.\/(pick|shapes)"/);   // nor does the registry, which kit gen reads
});
