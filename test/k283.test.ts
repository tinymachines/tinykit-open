// K283, what needs no browser. Before it, nine places of a page file linked or loaded whatever host the data named.
//
//   A value from data may stand only in the path, the query or the fragment of an address whose scheme and whole
//   host the page file wrote, after a "/", "?" or "#" it wrote as well; or in a path of this site; or, whole, where
//   it is a path of this site; or through the outside rule with its hosts listed. Anything else is words, and a
//   picture is not asked.
//
// What can be seen when a page file is read is refused then; the rest is held when the page is drawn. holds what a
// browser draws and asks for.
import { afterAll, describe as group, expect, test } from "bun:test";
import { createElement, isValidElement, type ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PageFault } from "../bin/pagelang/fault";
import { writeGen } from "../bin/pagelang/gen";
import { readPage } from "../bin/pagelang/read";
import { defineApp } from "../src/app";
import { Band } from "../src/components/Band";
import { Provenance } from "../src/components/Provenance";
import { SourceChip } from "../src/components/SourceChip";
import { ownAddress, writtenStart } from "../src/lib/addressrule";
import { outsideAddress } from "../src/lib/outsidehost";
import * as R from "../src/lib/pagerun";
import { dataMarked, safeMarked } from "../src/lib/safemd";

const temps: string[] = [];
afterAll(() => { for (const d of temps) rmSync(d, { recursive: true, force: true }); });
const page = (layout: string) => `page:\n  path: /roads\n  title: T\n  description: D\ndata:\n  r: { api: /api/v1/r }\nlayout:\n${layout}`;
const fault = (layout: string): string => { try { readPage(page(layout), "src/pages/roads.page.yaml", "roads"); } catch (e) { if (e instanceof PageFault) return e.what; throw e; } return "no fault: it read"; };
function app(layout: string): string {
  const dir = mkdtempSync(join(tmpdir(), "kit-k283-")); temps.push(dir);
  mkdirSync(join(dir, "src/pages"), { recursive: true });
  writeFileSync(join(dir, "src/pages/roads.page.yaml"), page(layout));
  writeGen(dir);
  return readFileSync(join(dir, "src/gen/pages/Roads.tsx"), "utf8");
}
const NOT = "Not where the host is, and not straight after it";
const TABLE = (link: string) => `  - widget: Table\n    rows: $data.r.rows\n    key: id\n    cols:\n      - { head: A, field: name, link: "${link}" }\n`;
const PROSE = (md: string) => `  - prose: ${JSON.stringify(md)}\n`;
// the forms of a value where the host is, or straight after it
const HOSTILE = ["https://{$item.h}/x", "https://{$item.h}", "http://{$item.h}/x", "https://example.com{$item.tail}/x", "https://example.com{$item.tail}", "https://example.com.{$item.tail}/x", "https://example.com:{$item.port}/x", "https://{$item.user}@example.com/x",
  "https://example.com@{$item.h}/x", "https://ex{$item.mid}ample.com/x", "//{$item.h}/x", "https:{$item.h}", "https:/{$item.h}/x", "mailto:{$item.who}", "mailto:{$item.who}@example.com", "mailto:someone@{$item.h}", "{$item.scheme}://example.com/x", "{$item.url}/x", "{$item.url}"];
// and where a value may stand
const HELD = ["/dex/{$item.id}", "/dex/{$item.kind}/{$item.id}?tab={$item.tab}#{$item.at}", "#{$item.id}", "https://example.com/{$item.id}", "https://example.com/x/{$item.id}?q={$item.q}#{$item.at}", "https://example.com?q={$item.q}", "https://example.com#{$item.at}",
  "http://example.com/{$item.id}", "https://earthquake.usgs.gov:8443/x/{$item.id}", "mailto:someone@example.com?subject={$item.id}"];

group("when a page file is read: a value never where the host is, nor straight after it", () => {
  test("where what the page file wrote begins", () => {
    for (const [fixed, want] of [["/dex/", "own"], ["/", "own"], ["#", "own"], ["#at-", "own"], ["https://example.com/", "outside"], ["https://example.com/x/", "outside"], ["https://example.com?q=", "outside"], ["https://example.com#", "outside"],
      ["http://example.com/", "outside"], ["https://Example.COM/", "outside"], ["https://example.com:8443/", "outside"], ["https://a.b-c.example/", "outside"], ["mailto:a@example.com?subject=", "mail"],
      ["https://", null], ["https://example.com", null], ["https://example.com.", null], ["https://example.com:", null], ["https://example.com:8443", null], ["https://user@", null], ["https://example.com@", null], ["https://ex", null],
      ["//", null], ["//example.com/", null], ["https:", null], ["https:/", null], ["mailto:", null], ["mailto:a@", null], ["mailto:a@example.com", null], ["", null], ["x", null], ["javascript:", null], ["data:text/html,", null],
      ["/\\", null], ["/\\example.com/", null], ["https://example.com\\", null], ["https://example.com\u3002", null], ["https://example.com\uff0e", null], ["https://example.com\uff61", null], ["https://example.com\u3002evil.example/", null],
      ["https://exa mple.com/", null], ["https://example.com/\u0000", null], ["/x\ty/", null], ["https://-example.com/", null]] as const)
      expect(`${JSON.stringify(fixed)} ${writtenStart(fixed)}`).toBe(`${JSON.stringify(fixed)} ${want}`);
  });
  test("a table's link", () => {
    // some were refused already, by the rule that was there (a link starts with where it goes: a scheme and "//", or a path)
    const older = (x: string) => !/^(https?:\/\/|mailto:)/.test(x);
    for (const h of HOSTILE.filter((x) => !older(x))) expect(`${h}: ${fault(TABLE(h)).includes(NOT)}`).toBe(`${h}: true`);
    for (const h of HOSTILE.filter(older)) expect(`${h}: ${fault(TABLE(h)).includes("a link starts with where it goes, written in the page file")}`).toBe(`${h}: true`);
    expect(HOSTILE.filter(older).length).toBe(6);
    for (const ok of HELD) expect(`${ok}: ${fault(TABLE(ok))}`).toBe(`${ok}: no fault: it read`);
    // a link with no value in it is as the page file wrote it
    expect(fault(TABLE("https://example.com"))).toBe("no fault: it read");
    expect(fault(TABLE("mailto:someone@example.com"))).toBe("no fault: it read");
  });
  test("an address prop written with a value in it: a Band's, a chip's, a picture's", () => {
    const band = (href: string) => `  - widget: Band\n    accent: c1\n    as: a\n    href: "${href.replace(/\$item/g, "$data.r")}"\n    children:\n      - prose: x\n`;
    const chip = (href: string) => `  - { widget: SourceChip, source: USGS, href: "${href.replace(/\$item/g, "$data.r")}" }\n`;
    const hero = (src: string) => `  - widget: Hero\n    mark: "${src.replace(/\$item/g, "$data.r")}"\n    children:\n      - prose: x\n`;
    for (const h of HOSTILE.filter((x) => x !== "{$item.url}")) for (const w of [band, chip, hero]) expect(`${h}: ${fault(w(h)).includes(NOT)}`).toBe(`${h}: true`);
    for (const ok of HELD) for (const w of [band, chip, hero]) expect(`${ok}: ${fault(w(ok))}`).toBe(`${ok}: no fault: it read`);
    // a value that is the whole address compiles: it is held when the page is drawn (below)
    for (const w of [band, chip, hero]) expect(fault(w("{$item.url}"))).toBe("no fault: it read");
  });
  test("prose: a link written out, a picture, a bare address, a link by reference", () => {
    const d = (h: string) => h.replace(/\$item/g, "$data.r");
    for (const h of HOSTILE.filter((x) => !/^mailto:\{|^\{\$item.url\}$/.test(x))) {
      expect(`link ${h}: ${fault(PROSE(`See [the page](${d(h)}) now.`)).includes(NOT)}`).toBe(`link ${h}: true`);
      expect(`picture ${h}: ${fault(PROSE(`![a picture](${d(h)})`)).includes(NOT)}`).toBe(`picture ${h}: true`);
      expect(`reference ${h}: ${fault(PROSE(`See [the page][1] now.\n\n[1]: ${d(h)}`)).includes(NOT)}`).toBe(`reference ${h}: true`);
    }
    // a bare address, which Markdown makes a link by itself
    for (const h of ["https://{$data.r.h}/x", "https://example.com{$data.r.tail}/x", "http://{$data.r.h}/x", "<https://{$data.r.h}/x>", "www.{$data.r.h}/x"]) expect(`bare ${h}: ${fault(PROSE(`See ${h} now.`)).includes(NOT)}`).toBe(`bare ${h}: true`);
    expect(fault(PROSE("| a | b |\n|---|---|\n| [x](https://{$data.r.h}/p) | y |"))).toContain(NOT);          // in a table's cell
    expect(fault(PROSE("- one\n  - [x](https://{$data.r.h}/p)\n"))).toContain(NOT);                            // in a list inside a list
    expect(fault(PROSE("> **[x](https://{$data.r.h}/p)**"))).toContain(NOT);                                   // in a quote, in bold
    expect(fault(PROSE("![x](https://{$data.r.h}/p.png)"))).toContain("a picture in prose with a value in it is not held (\"https://{value}/p.png\")");
    for (const ok of HELD.filter((x) => !x.startsWith("#"))) expect(`${ok}: ${fault(PROSE(`See [the page](${d(ok)}) and ![a picture](${d(ok)}).`))}`).toBe(`${ok}: no fault: it read`);
    // a value in a link's words, in the prose round it, and in code is no address
    expect(fault(PROSE("**{$data.r.h}**: see [{$data.r.h}](/dex/{$data.r.id}) and `https://{$data.r.h}/x` in code."))).toBe("no fault: it read");
    // prose with no value in it is the page file's own, as written
    expect(fault(PROSE("See [the USGS](https://earthquake.usgs.gov/) and https://example.com/x."))).toBe("no fault: it read");
  });
});

group("when the page is drawn: an address that is wholly a value", () => {
  const ELSEWHERE = ["https://evil.example/x", "http://evil.example/x", "//evil.example/x", "/\\evil.example/x", "\\\\evil.example/x", "https:evil.example", "javascript:alert(1)", "data:text/html,x", "mailto:a@evil.example", "evil.example/x", "x",
    "/x\ty", "/\t/evil.example", "/x y", " ", "", "/a\u3002b", "/\uff0e\uff0e/x", "/a\\b", "/x\u0000"];
  test("is itself only where it is a path of this site, or a place in the page", () => {
    for (const ok of ["/dex/eq", "/", "/dex/eq?page=2#top", "#top", "/a%20b", " /dex/eq "]) expect(ownAddress(ok)).toBe(ok.trim());
    for (const no of ELSEWHERE) expect(`${JSON.stringify(no)} ${ownAddress(no)}`).toBe(`${JSON.stringify(no)} undefined`);
    for (const no of [null, undefined, 7, true, {}, ["/x"]]) expect(ownAddress(no)).toBeUndefined();
    expect(R.ownAddr("/dex/eq")).toBe("/dex/eq");
    expect(R.ownAddr("https://evil.example/x")).toBeUndefined();
    expect(R.ownAddr(null)).toBeUndefined();
  });
  test("what the compiler writes for an address prop bound to data, and for one the page file began", () => {
    const src = app("  - widget: Band\n    accent: c1\n    as: a\n    href: $data.r.url\n    children:\n      - prose: x\n  - { widget: SourceChip, source: USGS, href: $data.r.url }\n  - { widget: SourceChip, source: USGS, href: \"https://example.com/x/{$data.r.id}\" }\n  - { widget: SourceChip, source: USGS, href: https://example.com/x }\n  - widget: Hero\n    mark: $data.r.picture\n    children:\n      - prose: x\n");
    expect(src).toContain(`<Band accent={"c1"} as={"a"} href={R.ownAddr(R.get(DATA.r, ["url"]))}>`);
    expect(src).toContain(`<SourceChip source={R.words("pg.roads.`);
    expect(src).toContain(`href={R.ownAddr(R.get(DATA.r, ["url"]))} />`);
    expect(src).toContain(`href={R.address(["https://example.com/x/", encodeURIComponent(R.text(R.get(DATA.r, ["id"])))].join(""))} />`);
    expect(src).toContain(`href={"https://example.com/x"} />`);
    expect(src).toContain(`<Hero mark={R.ownAddr(R.get(DATA.r, ["picture"]))}>`);
  });
  test("rows: an address in a row from data is held to this site; one the page file writes is as it wrote it", () => {
    const shape = { id: "text!", lon: "number!", lat: "number!", label: "text", href: "own?" } as const;
    const rows = R.records([{ id: "a", lon: 1, lat: 2, label: "A", href: "https://evil.example/x" }, { id: "b", lon: 1, lat: 2, label: "B", href: "/dex/eq/b" }, { id: "c", lon: 1, lat: 2, label: "C", href: "javascript:alert(1)" }, { id: "d", lon: 1, lat: 2, label: "D" }], shape);
    expect(rows.map((r) => `${r.id}:${r.href}`)).toEqual(["a:undefined", "b:/dex/eq/b", "c:undefined", "d:undefined"]);
    // bound whole, the rows are data's own: "own"; made field by field, a value is held and a written address kept
    const bound = app("  - { widget: GeoMap, label: M, points: $data.r.points }\n  - { widget: Graph, label: G, nodes: $data.r.nodes, edges: $data.r.edges }\n  - widget: Provenance\n    sources: [USGS]\n    licence: Public\n    snapshot: $data.r.snapshot\n");
    expect(bound).toContain(`points={(R.records(R.get(DATA.r, ["points"]), {"id":"text!","lon":"number!","lat":"number!","label":"text","sub":"text?","href":"own?","tone":"text?","r":"number?"}) as never)}`);
    expect(bound).toContain(`"sub":"text?","href":"own?"}`);
    expect(bound).toContain(`"url":"own?"`);
    const made = app("  - widget: GeoMap\n    label: M\n    points: { each: $data.r.points, as: { id: $item.id, lon: $item.lon, lat: $item.lat, label: $item.name, href: $item.url } }\n  - widget: GeoMap\n    label: N\n    points: { each: $data.r.points, as: { id: $item.id, lon: $item.lon, lat: $item.lat, label: $item.name, href: \"https://example.com/x/{$item.id}\" } }\n  - widget: GeoMap\n    label: O\n    points:\n      - { id: one, lon: 1, lat: 2, label: One, href: $data.r.url }\n      - { id: two, lon: 1, lat: 2, label: Two, href: https://example.com/two }\n");
    expect(made).toContain(`href: R.ownAddr(R.get(item, ["url"])) })), {"id":"text!","lon":"number!","lat":"number!","label":"text","sub":"text?","href":"address?"`);
    expect(made).toContain(`href: R.address(["https://example.com/x/", encodeURIComponent(R.text(R.get(item, ["id"])))].join("")) }))`);
    expect(made).toContain(`href: R.ownAddr(R.get(DATA.r, ["url"])) }`);
    expect(made).toContain(`href: "https://example.com/two" }`);
    expect(fault("  - widget: GeoMap\n    label: N\n    points: { each: $data.r.points, as: { id: $item.id, lon: $item.lon, lat: $item.lat, label: $item.name, href: \"https://{$item.h}/x\" } }\n")).toContain(NOT);
  });
  test("the link formatter: a link within this site, else the words", () => {
    const own = R.linkOwn("/dex/eq", "Earthquakes") as ReactElement<Record<string, unknown>>;
    expect(isValidElement(own)).toBe(true);
    expect(own.props.href).toBe("/dex/eq");
    expect(R.linkOwn("#top", undefined)).toMatchObject({ props: { href: "#top" } });
    for (const no of ELSEWHERE.filter((x) => x.trim() !== "")) { expect(R.linkOwn(no, "words")).toBe("words"); expect(R.linkOwn(no, undefined)).toBe(no); }
    const src = app("  - { widget: Stat, k: \"{$data.r.url|link}\", v: \"{$data.r.url|link:the page}\" }\n  - widget: Tag\n    text: \"{$data.r.url|link}\"\n");
    expect(src).toContain(`k={R.linkOwn(R.get(DATA.r, ["url"]), undefined)}`);
    expect(src.replace(/"pg\.roads\.[0-9a-f]+"/g, '"KEY"')).toContain(`v={R.linkOwn(R.get(DATA.r, ["url"]), R.words("KEY", "the page"))}`);
    expect(src).not.toContain("R.link(");
  });
  test("the outside formatter: the hosts a value may point to, each written whole", () => {
    const src = app("  - { widget: Stat, k: Source, v: \"{$data.r.url|outside:earthquake.usgs.gov:echo.epa.gov}\" }\n");
    expect(src).toContain(`v={R.outside(R.get(DATA.r, ["url"]), ["earthquake.usgs.gov","echo.epa.gov"], undefined)}`);
    const stat = (f: string) => fault(`  - { widget: Stat, k: Source, v: "{$data.r.url|${f}}" }\n`);
    expect(stat("outside")).toContain("outside takes 1 to 20 arguments, not 0");
    for (const no of ["outside:*.usgs.gov", "outside:usgs", "outside:Earthquake.usgs.gov", "outside:earthquake.usgs.gov.", "outside:xn--exmple-4nf.org", "outside:127.0.0.1"]) expect(`${no}: ${stat(no).includes("\"outside\" lists the hosts the value may point to, each written whole in plain lower-case letters")}`).toBe(`${no}: true`);
    expect(stat("outside:example.org:example.org")).toContain("\"outside\" names each host once");
    expect(stat("outside:example.org|upper")).toContain("\"outside\" is the last formatter of a value");
    expect(fault("  - prose: \"{$data.r.url|outside:example.org}\"\n")).toContain("\"outside\" makes a link, which only a place that draws");
    expect(stat(`outside:${Array.from({ length: 21 }, (_, i) => `h${i}.example.org`).join(":")}`)).toContain("outside takes 1 to 20 arguments, not 21");
  });
});

group("a widget's own outside list: an address from data may leave the site, to a host the page file lists", () => {
  const H = ["earthquake.usgs.gov", "echo.epa.gov"];
  test("the address: this site's, or an https one of exactly a listed host, as the browser reads it; else none", () => {
    expect(R.ownOr("/dex/eq", H)).toBe("/dex/eq");
    expect(R.ownOr("#top", H)).toBe("#top");
    expect(R.ownOr("https://earthquake.usgs.gov/earthquakes/eventpage/ak002e435qpj", H)).toBe("https://earthquake.usgs.gov/earthquakes/eventpage/ak002e435qpj");
    expect(R.ownOr("https://echo.epa.gov", H)).toBe("https://echo.epa.gov/");
    for (const no of ["https://evil.example/x", "http://earthquake.usgs.gov/x", "https://earthquake.usgs.gov.evil.example/x", "https://earthquake.usgs.gov@evil.example/x", "https://earthquake.usgs.gov:8443/x", "https://Earthquake.usgs.gov/x", "https://earthquake.usgs.gov./x",
      "https://earthquake.usgs.gov\u3002evil.example/x", "https://e\u0430rthquake.usgs.gov/x", "//earthquake.usgs.gov/x", "javascript:alert(1)", "data:text/html,x", " https://earthquake.usgs.gov/x", "https://earthquake.usgs.gov/a b", "", null, 7, ["https://earthquake.usgs.gov/x"]])
      expect(`${JSON.stringify(no)} ${R.ownOr(no, H)}`).toBe(`${JSON.stringify(no)} undefined`);
    expect(R.ownOr("https://earthquake.usgs.gov/x", [])).toBeUndefined();
    expect(R.ownOr("https://earthquake.usgs.gov/x", "earthquake.usgs.gov" as unknown as string[])).toBeUndefined();
  });
  test("a row from data: its address by the widget's list", () => {
    const shape = { id: "text!", label: "text", href: { own: H, o: true } } as const;
    const rows = R.records([{ id: "a", label: "A", href: "https://earthquake.usgs.gov/a" }, { id: "b", label: "B", href: "https://evil.example/b" }, { id: "c", label: "C", href: "/dex/c" }, { id: "d", label: "D" }, { id: "e", label: "E", href: "https://earthquake.usgs.gov.evil.example/e" }], shape);
    expect(rows.map((r) => `${r.id}:${r.href}`)).toEqual(["a:https://earthquake.usgs.gov/a", "b:undefined", "c:/dex/c", "d:undefined", "e:undefined"]);
    expect("href" in rows[3]!).toBe(false);
  });
  test("what a page file may write, and what the compiler writes for a chip, a Band, a snapshot, a map and a graph", () => {
    const src = app("  - { widget: SourceChip, source: USGS, href: $data.r.url, outside: [earthquake.usgs.gov, echo.epa.gov] }\n  - widget: Band\n    accent: c1\n    as: a\n    href: $data.r.url\n    outside: [earthquake.usgs.gov]\n    children:\n      - prose: x\n  - widget: Provenance\n    sources: [USGS]\n    licence: Public\n    snapshot: $data.r.snapshot\n    outside: [earthquake.usgs.gov]\n  - { widget: GeoMap, label: M, points: $data.r.points, outside: [earthquake.usgs.gov] }\n  - widget: GeoMap\n    label: N\n    outside: [earthquake.usgs.gov]\n    points: { each: $data.r.points, as: { id: $item.id, lon: $item.lon, lat: $item.lat, label: $item.name, href: $item.url } }\n  - { widget: Graph, label: G, nodes: $data.r.nodes, edges: $data.r.edges, outside: [earthquake.usgs.gov] }\n  - { widget: SourceChip, source: Plain, href: $data.r.url }\n");
    expect(src).toContain(`href={R.ownOr(R.get(DATA.r, ["url"]), ["earthquake.usgs.gov","echo.epa.gov"])} />`);
    expect(src).toContain(`<Band accent={"c1"} as={"a"} href={R.ownOr(R.get(DATA.r, ["url"]), ["earthquake.usgs.gov"])}>`);
    expect(src).toContain(`"url":{"own":["earthquake.usgs.gov"],"o":true}`);
    expect(src).toContain(`points={(R.records(R.get(DATA.r, ["points"]), {"id":"text!","lon":"number!","lat":"number!","label":"text","sub":"text?","href":{"own":["earthquake.usgs.gov"],"o":true},"tone":"text?","r":"number?"}) as never)}`);
    expect(src).toContain(`href: R.ownOr(R.get(item, ["url"]), ["earthquake.usgs.gov"]) }))`);
    expect(src).toContain(`"sub":"text?","href":{"own":["earthquake.usgs.gov"],"o":true}}`);                 // a graph's nodes
    // a widget that lists none holds its address to this site, and the list of one widget is not the next one's
    expect(src).toContain(`href={R.ownAddr(R.get(DATA.r, ["url"]))} />`);
    expect(src).not.toContain("outside={");                                                                   // the list is the page file's, not a prop of the widget
    const chip = (o: string) => fault(`  - { widget: SourceChip, source: USGS, href: $data.r.url, outside: ${o} }\n`);
    for (const no of ["[\"*.usgs.gov\"]", "[Earthquake.usgs.gov]", "[https://earthquake.usgs.gov]", "[earthquake.usgs.gov.]", "[xn--exmple-4nf.org]", "[127.0.0.1]", "[usgs]"]) expect(`${no}: ${chip(no).includes("a host is written whole, in plain lower-case letters")}`).toBe(`${no}: true`);
    expect(chip("[]")).toContain("\"outside\" is the list of hosts an address from data may point to in this SourceChip, each written whole");
    expect(chip("earthquake.usgs.gov")).toContain("\"outside\" is the list of hosts an address from data may point to in this SourceChip");
    expect(chip("[example.org, example.org]")).toContain("\"outside\" names each host once");
    expect(chip(`[${Array.from({ length: 21 }, (_, i) => `h${i}.example.org`).join(", ")}]`)).toContain("20 at most");
    // a picture from data is this site's or none: a Hero takes no list, nor does a widget that draws no link
    expect(fault("  - widget: Hero\n    mark: $data.r.picture\n    outside: [earthquake.usgs.gov]\n    children:\n      - prose: x\n")).toContain("\"outside\" is not a prop of Hero");
    expect(fault("  - { widget: Stat, k: a, v: b, outside: [earthquake.usgs.gov] }\n")).toContain("\"outside\" is not a prop of Stat");
  });
  test("how a link that leaves is drawn by the widgets: rel, its host, one arrow not read aloud, and the words read in its place", () => {
    defineApp({ name: "k283", title: "K283", tagline: "t", site: "https://k283.invalid", logo: "/logo.svg", doors: [], pages: [{ path: "/", title: "Home", description: "Home.", index: true, card: "plain" }] } as unknown as Parameters<typeof defineApp>[0]);
    const html = (el: ReactElement) => renderToString(el).replace(/<!-- -->/g, "");
    const END = `<span aria-hidden="true"> \u2197</span><span class="sr-only"> (leaves this site for earthquake.usgs.gov)</span>`;
    const chip = html(createElement(SourceChip, { source: "USGS", href: "https://earthquake.usgs.gov/x" }));
    expect(chip).toBe(`<a class="src-chip" href="https://earthquake.usgs.gov/x" rel="noopener noreferrer" data-outside="earthquake.usgs.gov">USGS${END}</a>`);
    expect(html(createElement(SourceChip, { source: "Here", href: "/dex" }))).toBe(`<a class="src-chip" href="/dex">Here</a>`);
    expect(html(createElement(SourceChip, { source: "None" }))).toBe(`<span class="src-chip">None</span>`);
    const band = html(createElement(Band, { accent: "c1", as: "a", href: "https://earthquake.usgs.gov/x", children: "A band" }));
    expect(band).toContain(`rel="noopener noreferrer"`);
    expect(band).toContain(`data-outside="earthquake.usgs.gov"`);
    expect(band).toContain(`A band${END}</a>`);
    expect(html(createElement(Band, { accent: "c1", as: "a", href: "/dex", children: "A band" }))).not.toContain("data-outside");
    const prov = html(createElement(Provenance, { sources: ["USGS"], licence: "Public", snapshot: { date: "2026-12-01", url: "https://earthquake.usgs.gov/file.parquet" } }));
    expect(prov).toContain(`<a class="standalone" href="https://earthquake.usgs.gov/file.parquet" rel="noopener noreferrer" data-outside="earthquake.usgs.gov">the file${END}</a>`);
    // the same end as a table's outside link has, so there is one arrow whichever widget draws it
    expect(html(R.outside("https://earthquake.usgs.gov/x", ["earthquake.usgs.gov"], "ComCat") as ReactElement)).toBe(`<a href="https://earthquake.usgs.gov/x" rel="noopener noreferrer" data-outside="earthquake.usgs.gov">ComCat${END}</a>`);
    expect(String(dataMarked(["earthquake.usgs.gov"]).parse("[ComCat](https://earthquake.usgs.gov/x)", { async: false })).trim()).toBe(`<p><a href="https://earthquake.usgs.gov/x" rel="noopener noreferrer" data-outside="earthquake.usgs.gov">ComCat${END}</a></p>`);
  });
});

group("Markdown", () => {
  const safe = (md: string) => String(safeMarked.parse(md, { async: false })).trim();
  const data = (md: string, hosts: string[] = []) => String(dataMarked(hosts).parse(md, { async: false })).trim();
  test("that the page file wrote: a link to another site carries rel; a picture only from this site, as before", () => {
    expect(safe("[USGS](https://earthquake.usgs.gov/x) [in](/lang) [at](#top) [mail](mailto:a@example.com)")).toBe(`<p><a href="https://earthquake.usgs.gov/x" rel="noopener noreferrer">USGS</a> <a href="/lang">in</a> <a href="#top">at</a> <a href="mailto:a@example.com">mail</a></p>`);
    expect(safe("![x](https://example.com/p.png) ![y](/logo.svg)")).toBe(`<p>x <img src="/logo.svg" alt="y"></p>`);
    // a value the compiler let stand in a written address's path is one encoded part of it
    expect(safe(`[x](https://example.com/x/${R.proseValue("a b/../c?d#e")})`)).toBe(`<p><a href="https://example.com/x/a%20b%2F..%2Fc%3Fd%23e" rel="noopener noreferrer">x</a></p>`);
  });
  test("from data: a link only to this site, or by the outside rule; a bare address and a reference the same", () => {
    const evil = "[x](https://evil.example/p) and https://evil.example/q and [y][1] and <https://evil.example/r>\n\n[1]: https://evil.example/s";
    expect(data(evil)).toBe("<p>x and https://evil.example/q and y and https://evil.example/r</p>");
    expect(data(evil)).not.toContain("<a");
    expect(data("[in](/dex/eq) [at](#top)")).toBe(`<p><a href="/dex/eq">in</a> <a href="#top">at</a></p>`);
    const listed = data("[ComCat](https://earthquake.usgs.gov/x) and https://earthquake.usgs.gov/y and [no](https://earthquake.usgs.gov.evil.example/z)", ["earthquake.usgs.gov"]);
    const END = `<span aria-hidden="true"> \u2197</span><span class="sr-only"> (leaves this site for earthquake.usgs.gov)</span>`;
    expect(listed).toBe(`<p><a href="https://earthquake.usgs.gov/x" rel="noopener noreferrer" data-outside="earthquake.usgs.gov">ComCat${END}</a> and <a href="https://earthquake.usgs.gov/y" rel="noopener noreferrer" data-outside="earthquake.usgs.gov">https://earthquake.usgs.gov/y${END}</a> and no</p>`);
    for (const no of ["[x](http://earthquake.usgs.gov/x)", "[x](https://Earthquake.usgs.gov/x)", "[x](https://earthquake.usgs.gov:8443/x)", "[x](https://earthquake.usgs.gov@evil.example/x)", "[x](https://earthquake.usgs.gov\u3002evil.example/x)", "[x](javascript:alert(1))", "[x](//evil.example/x)", "[x](mailto:a@evil.example)", "[x](/\\evil.example/x)"])
      expect(`${no}: ${data(no, ["earthquake.usgs.gov"])}`).toBe(`${no}: <p>x</p>`);
    // a picture only from this site, and HTML as words, as in the safe mode
    expect(data("![x](https://earthquake.usgs.gov/p.png) ![y](/logo.svg) <img src=x onerror=alert(1)>", ["earthquake.usgs.gov"])).toBe(`<p>x <img src="/logo.svg" alt="y"> &lt;img src=x onerror=alert(1)&gt;</p>`);
  });
  test("what the compiler writes: Markdown whose words are, or hold, a value is from data; hosts are held as an outside link's are", () => {
    const src = app("  - { widget: Markdown, md: $data.r.notes }\n  - { widget: Markdown, md: \"Notes: {$data.r.notes}\", outside: [earthquake.usgs.gov] }\n  - { widget: Markdown, md: \"See [the USGS](https://earthquake.usgs.gov/).\" }\n");
    expect(src).toContain(`<Markdown md={R.text(R.get(DATA.r, ["notes"]))} fromData={true} safe={true} />`);
    expect(src.replace(/"pg\.roads\.[0-9a-f]+"/g, '"KEY"')).toContain(`outside={["earthquake.usgs.gov"]} fromData={true} safe={true} />`);
    expect(src.replace(/"pg\.roads\.[0-9a-f]+"/g, '"KEY"')).toContain(`<Markdown md={R.words("KEY", "See [the USGS](https://earthquake.usgs.gov/).")} safe={true} />`);
    for (const no of ["[\"*.usgs.gov\"]", "[Earthquake.usgs.gov]", "[https://earthquake.usgs.gov]", "[]", "[example.org, example.org]"]) expect(fault(`  - { widget: Markdown, md: $data.r.notes, outside: ${no} }\n`)).not.toBe("no fault: it read");
  });
});

group("beside the rule", () => {
  test("the written form's https alone, and twenty hosts", () => {
    // with the browser's own reading left out of it, the written form refuses http by itself
    expect(/^https:\/\/([a-z0-9.-]+)(?=[/?#]|$)/.test("http://example.org/")).toBe(false);
    expect(outsideAddress("http://example.org/", ["example.org"])).toBeNull();
    expect(outsideAddress("https://example.org/", ["example.org"])).toEqual({ href: "https://example.org/", host: "example.org" });
    const twenty = Array.from({ length: 20 }, (_, i) => `h${i}.example.org`);
    const cols = (hosts: string[]) => `  - widget: Table\n    rows: $data.r.rows\n    key: id\n    cols:\n      - { head: A, field: name, outside: { hosts: [${hosts.join(", ")}] } }\n`;
    expect(fault(cols(twenty))).toBe("no fault: it read");
    expect(fault(cols([...twenty, "h20.example.org"]))).toContain("\"hosts\" lists 20 hosts at most, and this lists 21");
    for (const h of twenty) expect(outsideAddress(`https://${h}/x`, twenty)?.host).toBe(h);
  });
  test("hosts given as words by hand-written code match nothing: a part of the words is no host of a list", () => {
    expect(outsideAddress("https://example.org/", "example.org evil.example" as unknown as string[])).toBeNull();
    expect(outsideAddress("https://example.org/", "example.org" as unknown as string[])).toBeNull();
    expect(outsideAddress("https://ample.org/", "example.org" as unknown as string[])).toBeNull();
    expect(outsideAddress("https://example.org/", null as unknown as string[])).toBeNull();
  });
});
