// Mathematics in Markdown: $inline$, $$display$$ and ```math found and held as TeX for Temml; a dollar amount stays
// text; the TeX escaped in its placeholder; and Temml (the kit's own dependency) makes MathML of it.
import { describe, expect, test } from "bun:test";
import { Marked } from "marked";
import { mathExtension } from "../src/lib/mdmath";
import { SAFE } from "../src/lib/safemd";

const plain = new Marked({ gfm: true }, mathExtension), safe = new Marked(SAFE, mathExtension);
const p = (md: string, m = plain) => m.parse(md, { async: false }) as string;

describe("mathematics in Markdown", () => {
  test("inline and display formulas become placeholders holding their TeX", () => {
    expect(p("Energy is $E = mc^2$ here.")).toContain('<span class="math" data-tex="E = mc^2"><code>E = mc^2</code></span>');
    const d = p("Before.\n\n$$\n\\int_0^1 x^2\\,dx = \\tfrac{1}{3}\n$$\n\nAfter.");
    expect(d).toContain('<div class="math display" data-tex="\\int_0^1 x^2\\,dx = \\tfrac{1}{3}">');
    expect(d).toContain("<p>Before.</p>"); expect(d).toContain("<p>After.</p>");
    expect(p("```math\na^2 + b^2 = c^2\n```")).toContain('<div class="math display" data-tex="a^2 + b^2 = c^2">');
  });
  test("a dollar amount is never mathematics", () => {
    for (const md of ["It costs $5 and $10.", "Between $ 3 and $ 4", "Pay $20, or $30 later", "A lone $ sign"]) expect(p(md)).not.toContain('class="math');
    expect(p("Price \\$5, and $x$ is a variable")).toContain('data-tex="x"');
  });
  test("the TeX is escaped where it waits, and a reader's text stays safe around it", () => {
    expect(p('$a < b$')).toContain('data-tex="a &lt; b"><code>a &lt; b</code>');
    const s = p("$x$ and <script>alert(1)</script>", safe);
    expect(s).toContain('data-tex="x"'); expect(s).not.toContain("<script");
  });
  test("Temml makes MathML of it", async () => {
    const temml = (await import("temml")).default;
    const m = temml.renderToString("\\frac{a}{b}", { displayMode: true, throwOnError: true, trust: false });
    expect(m).toStartWith("<math"); expect(m).toContain("<mfrac>");
    expect(() => temml.renderToString("\\frac{a", { throwOnError: true })).toThrow();
  });
});

// tinykit's pin failed its typecheck: lib/mdmath imports temml, and an app that had none could not build
test("the kit carries temml itself: an app that shows Markdown installs nothing for it", async () => {
  const pkg = (await Bun.file(new URL("../package.json", import.meta.url)).json()) as { dependencies?: Record<string, string>; peerDependencies: Record<string, string> };
  expect(pkg.dependencies?.temml).toMatch(/^\d+\.\d+\.\d+$/);
  expect(pkg.peerDependencies.temml).toBeUndefined();
});
