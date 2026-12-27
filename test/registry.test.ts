// The widget registry (src/registry, the app language v0) held to each widget's own TypeScript props, read with the
// compiler: a prop's name, whether it must be given, and its type; an event's prop and what it carries; what stands
// inside the widget. A widget's prop renamed, retyped, added or removed without its entry fails here, and so does an
// entry that says more than the widget takes.
import { describe, expect, test } from "bun:test";
import ts from "typescript";
import { join } from "node:path";
import { REGISTRY, WIDGETS, type PropSpec, type PropType, type WidgetEntry } from "../src/registry/index";

const kit = join(import.meta.dir, "..");
const files = [...new Set(WIDGETS.map((w) => join(kit, "src", `${w.from}.tsx`)))];
const cfg = ts.readConfigFile(join(kit, "tsconfig.json"), ts.sys.readFile);
const opts = ts.parseJsonConfigFileContent(cfg.config, ts.sys, kit).options;
const program = ts.createProgram(files, { ...opts, noEmit: true });
const checker = program.getTypeChecker();

/** a TypeScript type, said the registry's way */
function said(t: ts.Type, node?: ts.TypeNode, depth = 0): string {
  // a type this deep is no prop a page file fills (a React event). It was 4, whose widgets hold lists inside rows (a
  // plot's series hold their points, each with its fields), which a page file does fill
  if (depth > 8) return checker.typeToString(t);
  if (node && /^(React\.)?ReactNode$/.test(node.getText())) return "node";
  if (t.aliasSymbol?.name === "ReactNode") return "node";
  if (t.isTypeParameter()) { const c = t.getConstraint(); return c ? said(c, undefined, depth + 1) : "any"; }
  if (t.isUnion()) {
    const parts = t.types.filter((x) => !(x.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null)));
    if (parts.length && parts.every((x) => x.flags & ts.TypeFlags.BooleanLiteral)) return "flag";
    if (parts.length && parts.every((x) => x.isStringLiteral())) return `one(${parts.map((x) => (x as ts.StringLiteralType).value).sort().join("|")})`;
    if (parts.length === 1) return said(parts[0]!, undefined, depth + 1);
    return `either(${parts.map((x) => said(x, undefined, depth + 1)).sort().join("|")})`;
  }
  if (t.symbol?.name === "Date" && !t.isUnion()) return "Date";   // A plot's x is a number, words or a Date; without a word for it a Date was said as its forty methods
  if (t.flags & ts.TypeFlags.String) return "text";
  if (t.flags & ts.TypeFlags.Number) return "number";
  if (t.flags & ts.TypeFlags.Boolean) return "flag";
  if (t.isStringLiteral()) return `one(${t.value})`;
  if (checker.isTupleType(t)) return `tuple(${checker.getTypeArguments(t as ts.TypeReference).map((x) => said(x, undefined, depth + 1)).join(",")})`;
  if (checker.isArrayType(t)) return `list(${said(checker.getTypeArguments(t as ts.TypeReference)[0]!, undefined, depth + 1)})`;
  const calls = t.getCallSignatures();
  if (calls.length) return `fn(${calls[0]!.getParameters().map((p) => { const pt = checker.getTypeOfSymbol(p); return pt.flags & ts.TypeFlags.Object ? checker.typeToString(pt) : said(pt, undefined, depth + 1); }).join(",")})`;
  if (t.flags & ts.TypeFlags.Object) {
    return `{${t.getProperties().map((p) => `${p.name}${p.flags & ts.SymbolFlags.Optional ? "?" : ""}:${said(checker.getTypeOfSymbol(p), (p.valueDeclaration as ts.PropertySignature | undefined)?.type, depth + 1)}`).sort().join(";")}}`;
  }
  return checker.typeToString(t);
}
/** a registry type, said the same way */
function want(t: PropType): string {
  // Two numbers, a number or words, a moment (a date as words, or a number: the widget takes a Date too, which no page
  // file can write), and a map keyed by name (TypeScript's Record<string, ...>, which has no named fields)
  if (typeof t === "string") return ({ text: "text", name: "text", address: "text", number: "number", flag: "flag", node: "node", pair: "tuple(text,text)", "number-pair": "tuple(number,number)", value: "either(number|text)", said: "either(number|text)", moment: "either(Date|number|text)", data: "unknown", "own-path": "list(either(text|tuple(unknown)))" } as const)[t];
  if ("map" in t) return "{}";
  if ("oneOf" in t) return `one(${[...t.oneOf].sort().join("|")})`;
  if ("list" in t) return `list(${want(t.list)})`;
  return `{${Object.entries(t.record).map(([k, s]) => `${k}${s.required ? "" : "?"}:${want(s.type)}`).sort().join(";")}}`;
}

/** a widget's props as TypeScript has them: name -> { type, optional, as its source writes it } */
function propsOf(w: WidgetEntry): Map<string, { type: string; optional: boolean; text: string }> {
  const src = program.getSourceFile(join(kit, "src", `${w.from}.tsx`))!;
  const mod = checker.getSymbolAtLocation(src)!;
  const exp = checker.getExportsOfModule(mod).find((s) => s.name === w.export);
  if (!exp) throw new Error(`${w.from} exports no ${w.export}`);
  const fn = checker.getTypeOfSymbolAtLocation(exp, src).getCallSignatures()[0];
  if (!fn) throw new Error(`${w.export} is not a component`);
  const param = fn.getParameters()[0];
  const out = new Map<string, { type: string; optional: boolean; text: string }>();
  if (!param) return out;
  for (const p of checker.getTypeOfSymbol(param).getProperties()) {
    const decl = p.valueDeclaration as ts.PropertySignature | undefined, type = checker.getTypeOfSymbol(p);
    out.set(p.name, { type: said(type, decl?.type), optional: !!(p.flags & ts.SymbolFlags.Optional), text: decl?.type?.getText().replace(/\s+/g, " ") ?? checker.typeToString(type) });
  }
  return out;
}

const GIVES = { text: "fn(text)", number: "fn(number)", nothing: "fn()", record: "fn(a record)" } as const;   // an event that gives a record is `made`: its prop is held to be there

describe("the registry agrees with each widget's TypeScript props", () => {
  for (const w of WIDGETS) {
    test(`${w.name} (${w.from})`, () => {
      const real = propsOf(w), claimed = new Set<string>();
      const wrong: string[] = [];
      for (const [name, spec] of Object.entries(w.props) as [string, PropSpec][]) {
        const to = spec.to ?? name, r = real.get(to);
        claimed.add(to);
        if (!r) { wrong.push(`${name}: ${w.export} has no prop "${to}"`); continue; }
        if (spec.made !== undefined) { if (`${r.text}${r.optional ? " | undefined" : ""}` !== spec.made && r.text !== spec.made) wrong.push(`${name}: the widget's "${to}" is ${r.text}, and the entry says ${spec.made}`); continue; }
        if (r.type !== want(spec.type)) wrong.push(`${name}: the widget takes ${r.type}, the entry says ${want(spec.type)}`);
        if (!!spec.required === r.optional) wrong.push(`${name}: the widget ${r.optional ? "can do without it" : "needs it"}, the entry says ${spec.required ? "it is needed" : "it is not"}`);
      }
      for (const [ev, e] of Object.entries(w.events)) {
        const r = real.get(e.prop);
        claimed.add(e.prop);
        if (!r) wrong.push(`event ${ev}: ${w.export} has no prop "${e.prop}"`);
        else if (!e.made && r.type !== GIVES[e.gives]) wrong.push(`event ${ev}: the widget's ${e.prop} is ${r.type}, the entry says ${GIVES[e.gives]}`);
        else if (!e.made && !!e.required === r.optional) wrong.push(`event ${ev}: the widget ${r.optional ? "can do without" : "needs"} ${e.prop}, the entry says ${e.required ? "it is needed" : "it is not"}`);
      }
      for (const k of Object.keys(w.fixed ?? {})) if (!real.has(k)) wrong.push(`fixed ${k}: ${w.export} has no such prop`);
      const kids = real.get("children");
      if (w.children) {
        claimed.add("children");
        if (!kids) wrong.push(`the entry says ${w.name} holds ${w.children.as}, and the widget takes no children`);
        else { if (kids.type !== "node") wrong.push(`children: the widget takes ${kids.type}`); if (w.children.required === kids.optional) wrong.push(`children: the widget ${kids.optional ? "can do without them" : "needs them"}, the entry says otherwise`); }
      } else if (kids) wrong.push(`the widget takes children, and the entry says nothing stands inside ${w.name}`);
      for (const k of w.left) { if (!real.has(k)) wrong.push(`left: ${w.export} has no prop "${k}" to leave out`); claimed.add(k); }
      for (const k of real.keys()) if (!claimed.has(k)) wrong.push(`the widget's prop "${k}" is in no entry: give it one, or name it in "left"`);
      expect(wrong).toEqual([]);
    });
  }
});

// v0.3.271 added five to v0's seventeen: BinBars, GeoMap, Graph, Plot and StackBars; v0.3.282 three more: Code, Fold
// and Mag; v0.3.324 the first display batch: Bars, HeatGrid, Lines, Meter, PageWindow, Progress and Sparkline;
// v0.3.325 the tap-to-open batch: Cards, Facts, Fetched, Item, Items, PictureCard, PillsOne, Press, Tiles, TilesMany
// and Tray; v0.3.326 Panels and Panel; v0.3.327 the shapes: Empty, Gallery, HowTo, Note and Timeline; then
// ModelDiagram and Notebook
test("the registry covers v0's seventeen, v0.3.271's five, v0.3.282's three, v0.3.324's seven, v0.3.325's eleven, v0.3.326's two, v0.3.327's five, the model diagram, the notebook and the three of issue 108, a job's steps", () => {
  expect(WIDGETS.map((w) => w.name).sort()).toEqual(["Band", "Bars", "BinBars", "Cards", "Code", "Empty", "Facts", "Fetched", "Filter", "Fold", "Gallery", "GeoMap", "Graph", "HBars", "HealthTag", "HeatGrid", "Hero", "HowTo", "Item", "Items", "JobSteps", "KindBadge", "Legend", "Lines", "Mag", "Markdown", "Meter", "ModelDiagram", "Note", "Notebook", "PageWindow", "Paging", "Panel", "Panels", "PictureCard", "Pills", "PillsOne", "Plot", "Press", "Progress", "ProjectCard", "Provenance", "Seg", "SourceChip", "Sparkline", "StackBars", "Stat", "Stats", "StatusTag", "Table", "Tag", "Tiles", "TilesMany", "Timeline", "TimelineBar", "Tray"]);
  expect(REGISTRY.size).toBe(56);
  for (const w of WIDGETS) expect(w.what.length).toBeGreaterThan(10);
});

// v0 regression 7: changing a widget's prop type without the registry fails. Shown on copies of the entries: what the
// comparison says when the entry (which is all that can differ here) is off by a type, a name, or whether it is needed.
test("an entry off by one thing is caught: a type, a name, a need, an event, a prop the widget gained", () => {
  const stat = propsOf(REGISTRY.get("Stat")!), tag = propsOf(REGISTRY.get("Tag")!), pills = propsOf(REGISTRY.get("Pills")!), hero = propsOf(REGISTRY.get("Hero")!);
  expect(stat.get("unit")).toEqual({ type: "text", optional: true, text: "string" });
  expect(stat.get("unit")!.type === want("number")).toBe(false);                     // unit retyped to a number in the entry
  expect(tag.get("tone")!.type).toBe("one(blue|deep|grey|ochre|teal|tint)");
  expect(tag.get("tone")!.type === want({ oneOf: ["blue", "ochre", "teal", "grey", "deep"] })).toBe(false);   // a tone the entry lacks
  expect(pills.get("onToggle")!.type).toBe("fn(text)");
  expect(pills.get("onToggle")!.type === GIVES.number).toBe(false);
  expect(pills.get("items")!.type).toBe(want(REGISTRY.get("Pills")!.props.items!.type));
  expect(hero.get("size")).toEqual({ type: "number", optional: true, text: "number" });
  expect(stat.has("colour")).toBe(false);                                           // a prop the entry would invent
  expect([...propsOf(REGISTRY.get("Table")!).keys()].sort()).toEqual(["caption", "captionHidden", "cards", "className", "cols", "empty", "page", "rowClass", "rowId", "rowKey", "rows", "server", "unit"]);
});
