// Just enough of a DOM for the vector layer's toNodes and patch under bun, with no browser: elements with attributes
// and children, text nodes, replaceChildren and replaceWith, and outerHTML written as SVG text is. Also what patch
// walks a group with (firstChild, nextSibling, insertBefore, removeChild), and a count of every change made to the
// tree (FakeEl.writes), so a test can say "this patch wrote once".
type Child = FakeEl | FakeText;
export class FakeText {
  nodeType = 3; parent: FakeEl | null = null; private said: string;
  constructor(text: string) { this.said = text; }
  get textContent() { return this.said; }
  set textContent(t: string) { this.said = t; FakeEl.writes++; }
  get nextSibling(): Child | null { const s = this.parent?.childNodes ?? []; return s[s.indexOf(this) + 1] ?? null; }
  get outerHTML() { return esc(this.said); }
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export class FakeEl {
  nodeType = 1; parent: FakeEl | null = null; childNodes: Child[] = []; private attrs = new Map<string, string>();
  // just enough of events for the vector layer's onPress: listeners on a node, an event sent to a node and up through
  // its parents, closest() by one attribute's value, contains()
  private heard = new Map<string, Set<(e: FakeEvent) => void>>();
  addEventListener(type: string, fn: (e: FakeEvent) => void) { if (!this.heard.has(type)) this.heard.set(type, new Set()); this.heard.get(type)!.add(fn); }
  removeEventListener(type: string, fn: (e: FakeEvent) => void) { this.heard.get(type)?.delete(fn); }
  /** an event of this type on this node, heard here and by each parent in turn; gives the event (defaultPrevented) */
  send(type: string, init: { key?: string; repeat?: boolean } = {}): FakeEvent {
    const e: FakeEvent = { type, target: this, key: init.key, repeat: !!init.repeat, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
    for (const n of this.line()) for (const fn of [...(n.heard.get(type) ?? [])]) fn(e);
    return e;
  }
  /** this node, then each of its parents in turn */
  private line(): FakeEl[] { const out: FakeEl[] = []; out.push(this); for (let p = this.parent; p; p = p.parent) out.push(p); return out; }
  /** the nearest of this node and its parents with [name="value"] */
  closest(sel: string): FakeEl | null {
    const m = /^\[([\w-]+)="([^"]*)"\]$/.exec(sel);
    if (!m) throw new TypeError(`fakedom: closest() reads [name="value"], not ${sel}`);
    return this.line().find((n) => n.getAttribute(m[1]!) === m[2]) ?? null;
  }
  contains(n: FakeEl | null): boolean { for (let x = n; x; x = x.parent) if (x === this) return true; return false; }
  /** every change made to any tree since it was last set to 0: an attribute set or taken off, a node put in, moved
   *  or taken out, a text node's words set */
  static writes = 0;
  constructor(public localName: string) {}
  setAttribute(n: string, v: string) { this.attrs.set(n, String(v)); FakeEl.writes++; }
  getAttribute(n: string) { return this.attrs.get(n) ?? null; }
  removeAttribute(n: string) { this.attrs.delete(n); FakeEl.writes++; }
  getAttributeNames() { return [...this.attrs.keys()]; }
  get parentNode() { return this.parent; }
  get firstChild(): Child | null { return this.childNodes[0] ?? null; }
  get nextSibling(): Child | null { const s = this.parent?.childNodes ?? []; return s[s.indexOf(this) + 1] ?? null; }
  append(...nodes: (Child | string)[]) { for (const n of nodes) { const c = typeof n === "string" ? new FakeText(n) : n; c.parent?.childNodes.splice(c.parent.childNodes.indexOf(c), 1); c.parent = this; this.childNodes.push(c); FakeEl.writes++; } }
  insertBefore(n: Child, ref: Child | null) { n.parent?.childNodes.splice(n.parent.childNodes.indexOf(n), 1); n.parent = this; this.childNodes.splice(ref ? this.childNodes.indexOf(ref) : this.childNodes.length, 0, n); FakeEl.writes++; return n; }
  removeChild(n: Child) { this.childNodes.splice(this.childNodes.indexOf(n), 1); n.parent = null; FakeEl.writes++; return n; }
  replaceChildren(...nodes: (Child | string)[]) { for (const c of this.childNodes) c.parent = null; if (this.childNodes.length) FakeEl.writes++; this.childNodes = []; this.append(...nodes); }
  replaceWith(n: FakeEl) { const p = this.parent!; p.childNodes[p.childNodes.indexOf(this)] = n; n.parent = p; this.parent = null; FakeEl.writes++; }
  get textContent(): string { return this.childNodes.map((c) => c.textContent).join(""); }
  get outerHTML(): string { return `<${this.localName}${[...this.attrs].map(([n, v]) => ` ${n}="${esc(v).replace(/"/g, "&quot;")}"`).join("")}>${this.childNodes.map((c) => c.outerHTML).join("")}</${this.localName}>`; }
}
/** a node as text with each element's attributes in the order of their names: two trees that differ only in the
 *  order their attributes were set in (one patched, one built) read the same */
export const sorted = (n: Child): string => n instanceof FakeEl ? `<${n.localName}${n.getAttributeNames().sort().map((a) => ` ${a}="${n.getAttribute(a)}"`).join("")}>${n.childNodes.map(sorted).join("")}</${n.localName}>` : n.textContent;
export interface FakeEvent { type: string; target: FakeEl; key?: string; repeat: boolean; defaultPrevented: boolean; preventDefault(): void }
export const fakeDoc = { createElementNS: (_ns: string, tag: string) => new FakeEl(tag) } as unknown as Document;
