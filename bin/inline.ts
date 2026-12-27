// Words written into a page: text a reader sees that is typed into a .tsx file rather than read from the app's copy
// files (src/copy/<lang>.json, lib/copy.ts t()). Such words cannot be translated, and the agent page, which reads its
// text from the copy files, would not carry them.
//
// What counts, in a .tsx file under src/:
//   - text between tags with a word in it (two letters in a row, in any script): <p>Hello</p>
//   - a quoted string or a plain template as a child: <p>{"Hello"}</p>
//   - a quoted string in an attribute a reader sees or hears: title, alt, placeholder, aria-label, aria-description,
//     aria-placeholder, aria-roledescription, label
//   - the words of a page kept in the file, one object a language: const WORDS = { en: { title: "..." }, es: {...} }
//     (two or more keys that are language codes, each an object with a quoted word in it): they are translated, but
//     only the bundle can read them, so the engine and an agent page cannot
// What does not: whatever sits inside <code>, <kbd>, <pre>, <samp>, <var>, <style> or <script>, and inside any element
// marked translate="no" (HTML's own mark for words that stay as they are: a name, a unit, a symbol); punctuation,
// digits and symbols with no word; a template with a value in it (it is built from data, and its words, if any, are
// the template's own to move). Tests (*.test.tsx) are not pages.
import ts from "typescript";

export interface Inline { line: number; text: string }

const LANG = /^[a-z]{2,3}(-[a-z0-9]+)*$/;
/** an object whose keys are two or more language codes, each an object holding a quoted word somewhere */
function perLanguage(o: ts.ObjectLiteralExpression): string[] | null {
  const props = o.properties.filter(ts.isPropertyAssignment);
  if (props.length < 2 || props.length !== o.properties.length) return null;
  const names = props.map((p) => (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name) ? p.name.text : ""));
  if (!names.every((n) => LANG.test(n)) || !names.includes("en")) return null;
  const worded = (n: ts.Node): boolean => (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) ? WORD.test(n.text) : ts.isTemplateExpression(n) ? WORD.test(n.head.text + n.templateSpans.map((t) => t.literal.text).join(" ")) : !!ts.forEachChild(n, (c) => worded(c) || undefined));
  return props.every((p) => ts.isObjectLiteralExpression(p.initializer) && worded(p.initializer)) ? names : null;
}

const SEEN_ATTRS = new Set(["title", "alt", "placeholder", "aria-label", "aria-description", "aria-placeholder", "aria-roledescription", "label"]);
const AS_IS = new Set(["code", "kbd", "pre", "samp", "var", "style", "script"]);
const WORD = /\p{L}{2}/u;

const tagName = (n: ts.JsxOpeningLikeElement) => n.tagName.getText();
const attr = (n: ts.JsxOpeningLikeElement, name: string) =>
  n.attributes.properties.find((p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText() === name);
const literal = (e: ts.Expression | undefined): string | null =>
  e && (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) ? e.text : null;

/** The words written into one .tsx file, each with its line (1-based), in order. */
export function inlineWords(source: string, file = "page.tsx"): Inline[] {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const out: Inline[] = [];
  const add = (node: ts.Node, text: string) => {
    const t = text.replace(/\s+/g, " ").trim();
    if (WORD.test(t)) out.push({ line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, text: t.slice(0, 80) });
  };
  const opening = (n: ts.Node): ts.JsxOpeningLikeElement | null =>
    ts.isJsxElement(n) ? n.openingElement : ts.isJsxSelfClosingElement(n) ? n : null;
  const asIs = (o: ts.JsxOpeningLikeElement) => AS_IS.has(tagName(o)) || literal((attr(o, "translate")?.initializer as ts.Expression | undefined) ?? undefined) === "no";

  const visit = (n: ts.Node) => {
    const o = opening(n);
    if (o && asIs(o)) return;   // nothing under it is read
    if (o) for (const p of o.attributes.properties) {
      if (!ts.isJsxAttribute(p) || !SEEN_ATTRS.has(p.name.getText()) || !p.initializer) continue;
      const v = ts.isStringLiteral(p.initializer) ? p.initializer.text : ts.isJsxExpression(p.initializer) ? literal(p.initializer.expression) : null;
      if (v !== null) add(p, v);
    }
    if (ts.isObjectLiteralExpression(n)) {
      const langs = perLanguage(n);
      if (langs) { out.push({ line: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1, text: `words kept here, one object a language (${langs.join(", ")})` }); return; }
    }
    if (ts.isJsxText(n)) add(n, n.text);
    else if (ts.isJsxExpression(n) && n.parent && (ts.isJsxElement(n.parent) || ts.isJsxFragment(n.parent))) {
      const v = literal(n.expression);
      if (v !== null) add(n, v);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}
