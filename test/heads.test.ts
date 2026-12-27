// Each page's own head and a plain reading, as files (bin/heads.ts, app.yaml nginx.heads): what an app's head service
// gave every reader, written by the build from the page table, the English copy and the words kit check saw.
import { describe, expect, test } from "bun:test";
import { headFiles, headOf, ROBOTS_INDEX, type HeadSite } from "../bin/heads";

const SHELL = `<!doctype html><html><head><meta charset="UTF-8" />
    <!--kit:head--><!--tc:head-->
    <title>Box</title>
    <!--/tc:head--><!--/kit:head-->
  </head><body><div id="root"></div><script type="module" src="/assets/x.js"></script></body></html>`;
const SITE: HeadSite = {
  site: "https://box.test", name: "Box", cdn: "https://cdn.example.com", logo: "https://box.test/logo.svg",
  pages: [
    { path: "/", title: "Box", description: "The home of the box.", index: true },
    { path: "/zoo", title: "Zoo", description: "Every widget, <live> & \"quoted\".", index: true },
    { path: "/account", title: "Account", description: "Your account.", index: false },
    { path: "/things/:id", title: "A thing", description: "One thing.", index: true },
  ],
  words: { "app.pages./zoo.title": "Widget zoo", "zoo.title": "The zoo", "zoo.lede": "Every widget, live.", "zoo.count": "{n} widgets" },
  shown: { "/zoo": ["zoo.title", "zoo.lede", "zoo.count", "nope"] },
};

describe("each page's own head and reading", () => {
  test("a page's head: its words, its canonical, the robots line, its card and the structured data", () => {
    const { head, reading } = headOf(SITE, SITE.pages[1]!);
    expect(head).toContain("<title>Widget zoo · Box</title>");
    expect(head).toContain('<meta name="description" content="Every widget, &lt;live&gt; &amp; &quot;quoted&quot;." />');
    expect(head).toContain('<link rel="canonical" href="https://box.test/zoo" />');
    expect(head).toContain(`<meta name="robots" content="${ROBOTS_INDEX}" />`);
    expect(head).toContain('<meta property="og:title" content="Widget zoo" />');
    expect(head).toContain('<meta property="og:image" content="https://cdn.example.com/api/v1/card?url=https%3A%2F%2Fbox.test%2Fzoo&amp;lang=en" />');
    const lds = [...head.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]!));
    expect(lds.map((x) => x["@type"])).toEqual(["WebSite", "BreadcrumbList"]);
    expect(lds[0].publisher.logo).toBe("https://box.test/logo.svg");
    expect(lds[1].itemListElement[1]).toEqual({ "@type": "ListItem", position: 2, name: "Widget zoo", item: "https://box.test/zoo" });
    expect(reading).toBe('<article class="kit-reading"><h1>Widget zoo</h1><p>Every widget, &lt;live&gt; &amp; &quot;quoted&quot;.</p><h2>The zoo</h2><p>Every widget, live.</p>'
      + '<nav aria-label="Box"><ul><li><a href="/">Box</a></li></ul></nav></article>');
  });
  test("a page not listed says noindex; the home page has no crumbs and its title alone", () => {
    expect(headOf(SITE, SITE.pages[2]!).head).toContain('<meta name="robots" content="noindex, follow" />');
    const home = headOf(SITE, SITE.pages[0]!).head;
    expect(home).toContain("<title>Box</title>");
    expect(home).not.toContain("BreadcrumbList");
    expect(home).toContain('<link rel="canonical" href="https://box.test/" />');
  });
  test("a file for each fixed page, none for a pattern, the shell's marks and root filled", () => {
    const { files, wrong } = headFiles(SHELL, SITE);
    expect(wrong).toBeNull();
    expect(Object.keys(files).sort()).toEqual(["account/index.html", "index.html", "zoo/index.html"]);
    const zoo = files["zoo/index.html"]!;
    expect(zoo).toContain("<!--kit:head-->\n    <title>Widget zoo · Box</title>");
    expect(zoo).not.toContain("<!--tc:head-->");
    expect(zoo).toContain('<div id="root"><article class="kit-reading"><h1>Widget zoo</h1>');
    expect(zoo).toContain('<script type="module" src="/assets/x.js"></script>');
  });
  test("a shell with no marks, or no empty root, is said, and nothing is written", () => {
    expect(headFiles("<html><title>x</title><div id=\"root\"></div></html>", SITE).wrong).toContain("<!--kit:head-->");
    expect(headFiles(SHELL.replace('<div id="root"></div>', '<div id="root">x</div>'), SITE).wrong).toContain("empty");
  });
  test("a value with $& in it is put in as it is", () => {
    const s = { ...SITE, pages: [{ path: "/zoo", title: "Cost $& more $1", description: "d", index: true }], words: {} };
    expect(headFiles(SHELL, s).files["zoo/index.html"]).toContain("<title>Cost $&amp; more $1 · Box</title>");
  });
});
