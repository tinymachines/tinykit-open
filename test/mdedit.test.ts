// The Markdown editor: its edits over the text and the selection (lib/mdedit.ts), and the preview's safe Markdown
// (lib/safemd.ts): a reader's HTML as text, links and pictures held to safe addresses.
import { describe, expect, test } from "bun:test";
import { link, prefixLines, wrap } from "../src/lib/mdedit";
import { safeMarked } from "../src/lib/safemd";

describe("the editor's edits", () => {
  test("bold wraps the selection, and again unwraps it; nothing selected puts a word in, selected", () => {
    expect(wrap("a big day", 2, 5, "**", "bold")).toEqual({ text: "a **big** day", start: 4, end: 7 });
    expect(wrap("a **big** day", 4, 7, "**", "bold")).toEqual({ text: "a big day", start: 2, end: 5 });
    expect(wrap("ab", 1, 1, "_", "italic")).toEqual({ text: "a_italic_b", start: 2, end: 8 });
  });
  test("a list, a quote, a heading: each line of the selection; again takes it off; a heading replaces a heading", () => {
    expect(prefixLines("one\ntwo\nthree", 0, 7, "- ")).toEqual({ text: "- one\n- two\nthree", start: 0, end: 11 });
    expect(prefixLines("- one\n- two", 0, 11, "- ").text).toBe("one\ntwo");
    expect(prefixLines("x\n### Old", 4, 4, "## ").text).toBe("x\n## Old");
    expect(prefixLines("a\nb\nc", 2, 5, "", true).text).toBe("a\n1. b\n2. c");
    expect(prefixLines("1. a\n2. b", 0, 9, "", true).text).toBe("a\nb");
    expect(prefixLines("said\n\nmore", 0, 10, "> ").text).toBe("> said\n\n> more");
  });
  test("a link around the selection, the address selected to type over", () => {
    const l = link("see the map now", 4, 11, "link text");
    expect(l.text).toBe("see [the map](https://) now");
    expect(l.text.slice(l.start, l.end)).toBe("https://");
    expect(link("", 0, 0, "link text").text).toBe("[link text](https://)");
  });
});

describe("the preview's safe Markdown", () => {
  const p = (md: string) => safeMarked.parse(md, { async: false }) as string;
  test("HTML a reader typed is shown as text", () => {
    expect(p("<script>alert(1)</script>")).not.toContain("<script");
    expect(p("hi <img src=x onerror=alert(1)> there")).toContain("&lt;img src=x onerror=alert(1)&gt;");
  });
  test("a link only to http, https, mailto, this site or a #place; else its words", () => {
    expect(p("[a](https://x.test/p)")).toContain('<a href="https://x.test/p" rel="noopener noreferrer">a</a>');   // (a link to another site carries rel, so it is told nothing of this page)
    expect(p("[b](/dex/eq)")).toContain('<a href="/dex/eq">b</a>');
    expect(p("[c](mailto:a@b.test)")).toContain('href="mailto:a@b.test"');
    expect(p("[d](javascript:alert(1))")).not.toContain("<a");
    expect(p("[e](//evil.test/x)")).not.toContain("<a");
    expect(p('[f](https://x.test/ "say \\"hi\\"")')).toContain('title="say &quot;hi&quot;"');
  });
  test("a picture only from this site; else its alt words", () => {
    expect(p("![a map](/maps/eq.png)")).toContain('<img src="/maps/eq.png" alt="a map">');
    expect(p("![tracked](https://evil.test/p.gif)")).not.toContain("<img");
  });
  test("Markdown is still Markdown: bold, lists, tables, code", () => {
    const h = p("**b** _i_\n\n- one\n- two\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n`x<y`");
    expect(h).toContain("<strong>b</strong>"); expect(h).toContain("<li>one</li>"); expect(h).toContain("<table>"); expect(h).toContain("<code>x&lt;y</code>");
  });
});
