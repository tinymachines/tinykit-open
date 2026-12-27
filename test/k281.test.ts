// K281, what needs no browser.
//
// The rule stays that a link's address is written by the page file. The one narrow addition: a column may be marked
// as an outside link by naming the hosts it may point to, each whole. The kit then makes the value a link only when
// it is an https address whose host is exactly one of those, with no user, password or port; it is drawn as leaving
// the site (rel noopener noreferrer, and said so). Anything else is the cell's words: http, another scheme, a
// relative address, a host not listed, a value that does not parse. No wildcard hosts.
//
// Each refusal below fails with its part of the rule taken out (the take-outs' logs say which). holds the same in a
// browser.
import { afterAll, describe as group, expect, test } from "bun:test";
import { isValidElement, type ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PageFault } from "../bin/pagelang/fault";
import { writeGen } from "../bin/pagelang/gen";
import { readPage } from "../bin/pagelang/read";
import { OUTSIDE_HOST, OUTSIDE_MOST, readsAs } from "../src/lib/outsidehost";
import * as R from "../src/lib/pagerun";

const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
const page = (col: string) => `page:\n  path: /record\n  title: T\n  description: D\ndata:\n  slot: { api: /api/v1/slot }\nlayout:\n  - widget: Table\n    rows: $data.slot.rows\n    key: key\n    cols:\n      - { head: Field, field: key }\n      - ${col}\n`;
const fault = (col: string): string => { try { readPage(page(col), "src/pages/record.page.yaml", "record"); } catch (e) { if (e instanceof PageFault) return e.what; throw e; } return "no fault: it read"; };
function app(col: string): string {
  const dir = mkdtempSync(join(tmpdir(), "kit-k281-")); temps.push(dir);
  mkdirSync(join(dir, "src/pages"), { recursive: true });
  writeFileSync(join(dir, "src/pages/record.page.yaml"), page(col));
  writeGen(dir);
  return readFileSync(join(dir, "src/gen/pages/Record.tsx"), "utf8");
}
const H = ["earthquake.usgs.gov", "example.org"];
const linked = (v: unknown, hosts: readonly string[] = H) => R.outsideAddress(v, hosts)?.href ?? "words";

group("what a page file may write", () => {
  test("a column marked as an outside link, by the hosts it may point to", () => {
    const src = app("{ head: Value, field: text, outside: { from: value, hosts: [earthquake.usgs.gov, example.org] } }");
    expect(src).toContain(`cell: (item) => R.outside(R.get(item, ["value"]), ["earthquake.usgs.gov","example.org"], R.text(R.get(item, ["text"])))`);
    // "from" left out: the column's own field holds the address, and is its words
    expect(app("{ head: Link, field: url, outside: { hosts: [example.org] } }")).toContain(`cell: (item) => R.outside(R.get(item, ["url"]), ["example.org"], R.text(R.get(item, ["url"])))`);
    // with a formatter, and the field shown in its place where it is empty: the words are the cell's own
    expect(app("{ head: Value, field: text, format: upper, or: key, outside: { from: links.usgs, hosts: [example.org] } }")).toContain(`R.outside(R.get(item, ["links","usgs"]), ["example.org"], R.fmt.upper(R.firstOf(R.get(item, ["text"]), R.get(item, ["key"]))))`);
  });
  test("hosts are written whole, in plain lower-case letters, and nothing else is a host", () => {
    const hosts = (list: string) => fault(`{ head: V, field: text, outside: { hosts: ${list} } }`);
    for (const ok of ["[earthquake.usgs.gov]", "[a.co, echo.epa.gov, www.ncei.noaa.gov, my-site.example.org, 3com.example]"]) expect(hosts(ok)).toBe("no fault: it read");
    const NOT = "a host is written whole, in plain lower-case letters: \"earthquake.usgs.gov\"";
    for (const no of ["\"*.usgs.gov\"", "\"*\"", "usgs.*", "\"https://earthquake.usgs.gov\"", "\"earthquake.usgs.gov/\"", "\"earthquake.usgs.gov:443\"", "earthquake.usgs.gov.", ".usgs.gov", "Earthquake.USGS.gov", "localhost", "gov",
      "127.0.0.1", "\"[::1]\"", "xn--exmple-4nf.org", "www.xn--e1afmkfd.example", "exаmple.org", "\"exa mple.org\"", "example..org", "-example.org", "example-.org", "user@example.org", "\"example.org?x\"", "example.o", "7", "true", "[a.co]", "{ a: b }", "\"\""])
      expect(`${no}: ${hosts(`[${no}]`).slice(0, NOT.length)}`).toBe(`${no}: ${NOT}`);
    expect(hosts("[example.org]")).toBe("no fault: it read");
    expect(hosts("[]")).toContain("\"hosts\" is the list of hosts the link may point to, each written whole");
    expect(hosts("example.org")).toContain("\"hosts\" is the list of hosts the link may point to, each written whole");
    expect(hosts("[example.org, example.org]")).toContain("\"hosts\" names each host once");
    expect(hosts(`[${Array.from({ length: OUTSIDE_MOST + 1 }, (_, i) => `h${i}.example.org`).join(", ")}]`)).toContain(`"hosts" lists ${OUTSIDE_MOST} hosts at most, and this lists ${OUTSIDE_MOST + 1}`);
    expect(hosts(`[${Array.from({ length: OUTSIDE_MOST }, (_, i) => `h${i}.example.org`).join(", ")}]`)).toBe("no fault: it read");
    expect(OUTSIDE_HOST.test("a".repeat(64) + ".org")).toBe(false);                 // a part of a name is 63 letters at most
    expect(OUTSIDE_HOST.test(Array.from({ length: 60 }, () => "abcd").join(".") + ".org")).toBe(false);   // and a name 253
  });
  test("an outside link stands alone, with hosts, and the page file's own link rule is as it was", () => {
    expect(fault("{ head: V, field: text, outside: true }")).toContain("\"outside\" makes the cell a link to an address the row holds, only where that address is an https one of a host listed here");
    expect(fault("{ head: V, field: text, outside: example.org }")).toContain("\"outside\" makes the cell a link to an address the row holds");
    expect(fault("{ head: V, field: text, outside: [example.org] }")).toContain("\"outside\" makes the cell a link to an address the row holds");
    expect(fault("{ head: V, field: text, outside: { from: value } }")).toContain("\"hosts\" is the list of hosts the link may point to");
    expect(fault("{ head: V, field: text, outside: { hosts: [example.org], any: true } }")).toContain("\"any\" is not something an outside link has. It has hosts and from");
    expect(fault("{ head: V, field: text, outside: { hosts: [example.org], schemes: [http] } }")).toContain("\"schemes\" is not something an outside link has");
    expect(fault("{ head: V, field: text, outside: { hosts: [example.org], from: \"a b\" } }")).toContain("\"from\" is the row's field that holds the address");
    expect(fault("{ head: V, field: text, outside: { hosts: [example.org], from: constructor } }")).toContain("\"from\" is the row's field that holds the address");
    expect(fault("{ head: V, field: text, outside: { hosts: [example.org], from: $item.value } }")).toContain("\"from\" is the row's field that holds the address");
    expect(fault("{ head: V, field: text, link: \"/x/{$item.key}\", outside: { hosts: [example.org] } }")).toContain("a cell has one link: \"link\" (an address the page file writes) or \"outside\"");
    expect(fault("{ head: V, field: text, tag: { a: teal }, outside: { hosts: [example.org] } }")).toContain("\"outside\" goes with a field or a formatter: a tag is no link");
    // the rule that stays: a link's address starts with what the page file writes, and a formatter makes no link in a cell
    expect(fault("{ head: V, field: text, link: \"{$item.value}\" }")).toContain("a link starts with where it goes, written in the page file");
    expect(fault("{ head: V, field: text, format: link }")).toContain("\"link\" is not a cell's formatter");
  });
});

group("what the kit links: an https address of exactly a listed host, and nothing else", () => {
  test("linked", () => {
    expect(linked("https://earthquake.usgs.gov/earthquakes/eventpage/ak002e435qpj")).toBe("https://earthquake.usgs.gov/earthquakes/eventpage/ak002e435qpj");
    expect(linked("https://example.org")).toBe("https://example.org/");
    expect(linked("https://example.org/")).toBe("https://example.org/");
    expect(linked("https://example.org?x=1&y=2#top")).toBe("https://example.org/?x=1&y=2#top");
    expect(linked("https://example.org/a%20b/c?q=%3Cscript%3E")).toBe("https://example.org/a%20b/c?q=%3Cscript%3E");
    expect(R.outsideAddress("https://example.org/x", H)).toEqual({ href: "https://example.org/x", host: "example.org" });
  });
  test("another scheme, or none: words", () => {
    for (const v of ["http://example.org/", "javascript:alert(1)", "JaVaScRiPt:alert(1)", "javascript://example.org/%0Aalert(1)", "data:text/html,<script>alert(1)</script>", "data:text/html;base64,PHNjcmlwdD4=", "vbscript:x", "file:///etc/passwd", "ftp://example.org/",
      "mailto:a@example.org", "blob:https://example.org/1", "ws://example.org/", "wss://example.org/", "view-source:https://example.org/", "//example.org/x", "/dex/eq", "./x", "x", "example.org", "example.org/x", "https:example.org", "https:/example.org", "https:///example.org", "https//example.org", "", "#"])
      expect(`${v} -> ${linked(v)}`).toBe(`${v} -> words`);
  });
  test("a host that is not exactly a listed one: words", () => {
    for (const v of ["https://example.org.evil.test/", "https://example.org.evil.test", "https://evilexample.org/", "https://evil-example.org/", "https://www.example.org/", "https://sub.earthquake.usgs.gov/", "https://usgs.gov/", "https://org/",
      "https://example.org./", "https://example.org.", "https://example.org../", "https://.example.org/", "https://example.orgx/", "https://example.or/", "https://example.org-/", "https://evil.test/example.org", "https://evil.test/?https://example.org/", "https://evil.test#https://example.org/"])
      expect(`${v} -> ${linked(v)}`).toBe(`${v} -> words`);
  });
  test("a listed host as the user part, a password, a port: words", () => {
    for (const v of ["https://example.org@evil.test/", "https://example.org:x@evil.test/", "https://example.org%40evil.test/", "https://user@example.org/", "https://user:pw@example.org/", "https://@example.org/", "https://:@example.org/",
      "https://example.org:443/", "https://example.org:8443/", "https://example.org:/", "https://example.org:0/"])
      expect(`${v} -> ${linked(v)}`).toBe(`${v} -> words`);
  });
  test("not written the plain way: mixed case, other letters that look the same, punycode, numbers: words", () => {
    for (const v of ["HTTPS://example.org/", "Https://example.org/", "https://Example.org/", "https://EXAMPLE.ORG/", "https://example.Org/",
      "https://exаmple.org/", "https://еxample.org/", "https://example.оrg/", "https://examplе.org/", "https://exａmple.org/", "https://example。org/", "https://example․org/",
      "https://xn--exmple-4nf.org/", "https://xn--80ak6aa92e.com/", "https://127.0.0.1/", "https://2130706433/", "https://0x7f.1/", "https://[::1]/", "https://[2001:db8::1]/", "https://example%2Eorg/", "https://example%2eorg/", "https://ex%61mple.org/"])
      expect(`${JSON.stringify(v)} -> ${linked(v)}`).toBe(`${JSON.stringify(v)} -> words`);
    // and none is linked though the very host is listed: a page file cannot list one (above), and a list given by
    // hand-written code is held to a plain name too
    expect(linked("https://xn--exmple-4nf.org/", ["xn--exmple-4nf.org"])).toBe("words");
    expect(linked("https://127.0.0.1/", ["127.0.0.1"])).toBe("words");
    expect(linked("https://localhost/", ["localhost"])).toBe("words");
    expect(linked("https://example.org./", ["example.org."])).toBe("words");
    expect(linked("https://a.co/", ["a.co"])).toBe("https://a.co/");
  });
  test("a blank, a control character, a backslash, or a letter that is not plain: words; nothing is put right on the way", () => {
    for (const v of [" https://example.org/", "https://example.org/ ", "https://example.org/a b", "\thttps://example.org/", "https://exam\tple.org/", "https://example.org/\n", "https:\n//example.org/", "ht\ttps://example.org/", "https://example.org/\u0000", "\u0000https://example.org/",
      "https://example.org\\@evil.test/", "https://example.org/a\\b", "https:\\\\example.org/", "https://example.org/‮gpj.exe", "https://example.org/é", "https://example.org/​", "﻿https://example.org/", "https://example.org/\u007f"])
      expect(`${JSON.stringify(v)} -> ${linked(v)}`).toBe(`${JSON.stringify(v)} -> words`);
    expect(linked(`https://example.org/${"a".repeat(2048)}`)).toBe("words");
    expect(linked(`https://example.org/${"a".repeat(2000)}`)).not.toBe("words");
  });
  test("what is no words at all, and a list of no hosts: words", () => {
    for (const v of [null, undefined, 7, true, {}, ["https://example.org/"], { href: "https://example.org/" }, new URL("https://example.org/")]) expect(linked(v)).toBe("words");
    expect(linked("https://example.org/", [])).toBe("words");
    expect(linked("https://example.org/", ["*"])).toBe("words");                   // there is no wildcard
    expect(linked("https://example.org/", ["*.org"])).toBe("words");
    expect(linked("https://example.org/", ["example"])).toBe("words");
    expect(linked("https://example.org/", ["Example.org"])).toBe("words");
  });
});

group("the second guard: the browser's own reading of the address", () => {
  test("refuses, by itself, what the written form refuses: it does not rest on it", () => {
    expect(readsAs("https://example.org/x?y#z", "example.org")).toBe("https://example.org/x?y#z");
    expect(readsAs("https://example.org", "example.org")).toBe("https://example.org/");
    for (const v of ["https://example.org@evil.test/", "https://example.org:x@evil.test/", "https://user@example.org/", "https://user:pw@example.org/", "https://:pw@example.org/", "https://example.org:8443/", "https://example.org.evil.test/", "https://evil.test/example.org",
      "http://example.org/", "javascript:alert(1)", "data:text/html,x", "//example.org/", "/x", "example.org", "", "https://", "https://exa mple.org/", "https://example.org./", "https://ex\u0430mple.org/", "wss://example.org/", "blob:https://example.org/1"])
      expect(`${JSON.stringify(v)} -> ${readsAs(v, "example.org")}`).toBe(`${JSON.stringify(v)} -> null`);
    // the browser reads a host in capitals, and a port that is the scheme's own, as the plain host: the written form is what refuses those
    expect(readsAs("https://EXAMPLE.org/", "example.org")).toBe("https://example.org/");
    expect(readsAs("https://example.org:443/", "example.org")).toBe("https://example.org/");
    // a backslash is a slash to a browser, so this one goes to the listed host after all; it is still not written the plain way
    expect(readsAs("https://example.org\\@evil.test/", "example.org")).toBe("https://example.org/@evil.test/");
    expect(linked("https://example.org\\@evil.test/")).toBe("words");
    expect(linked("https://EXAMPLE.org/")).toBe("words");
    expect(linked("https://example.org:443/")).toBe("words");
  });
});

group("how it is drawn", () => {
  test("a link that gives the other site nothing of this page, and says it leaves; the words alone otherwise", () => {
    const a = R.outside("https://earthquake.usgs.gov/earthquakes/eventpage/ak002e435qpj", H, "ComCat") as ReactElement<Record<string, unknown>>;
    expect(isValidElement(a)).toBe(true);
    expect(a.type).toBe("a");
    expect(a.props.href).toBe("https://earthquake.usgs.gov/earthquakes/eventpage/ak002e435qpj");
    expect(a.props.rel).toBe("noopener noreferrer");
    expect(a.props["data-outside"]).toBe("earthquake.usgs.gov");
    expect(a.props.onClick).toBeUndefined();                                        // the browser's own link, not the app's router
    expect(a.props.target).toBeUndefined();
    const html = renderToString(a);
    expect(html).toContain(">ComCat<");
    expect(html).toContain(`<span aria-hidden="true"> ↗</span>`);
    expect(html.replace(/<!-- -->/g, "")).toContain(`<span class="sr-only"> (leaves this site for earthquake.usgs.gov)</span>`);
    // the address in the link is the one the kit held, as the browser reads it, not the value as it came
    expect((R.outside("https://example.org", H, "x") as ReactElement<Record<string, unknown>>).props.href).toBe("https://example.org/");
    expect((R.outside("https://example.org?q=a b".replace(" ", "%20"), H, "x") as ReactElement<Record<string, unknown>>).props.href).toBe("https://example.org/?q=a%20b");
    // its words where none are given: the address as written
    expect(renderToString(R.outside("https://example.org/x", H, "") as ReactElement)).toContain(">https://example.org/x<");
    // not a link: the words, as words (a string, so nothing in them is markup)
    expect(R.outside("javascript:alert(1)", H, "ComCat")).toBe("ComCat");
    expect(R.outside("https://example.org.evil.test/", H, "")).toBe("https://example.org.evil.test/");
    expect(R.outside("<img src=x onerror=alert(1)>", H, "<b>bold</b>")).toBe("<b>bold</b>");
    expect(R.outside(null, H, "")).toBe("");
    // the words of a link are words too
    expect(renderToString(R.outside("https://example.org/x", H, "<img src=x onerror=alert(1)>") as ReactElement)).toContain("&lt;img src=x onerror=alert(1)&gt;");
  });
  test("the words for leaving, in each language the kit has", () => {
    for (const lang of ["en", "es", "ja"]) expect((JSON.parse(readFileSync(join(import.meta.dir, `../src/copy/${lang}.json`), "utf8")) as { kit: { link: { outside: string } } }).kit.link.outside).toContain("{host}");
  });
});
