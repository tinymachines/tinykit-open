// Table rendered once with react-dom/server: a card a row on a phone by default (table.data.cards), at every width with
// cards="always" (table.data.cards.always), and a plain table with cards false; every cell but the lead carries its
// column's name in data-k, which the card shows.
import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { Table } from "../src/components/Table";

const rows = [{ id: "a", n: 1 }, { id: "b", n: 2 }];
const cols = [{ key: "id", head: "Name", cell: (r: { id: string }) => r.id }, { key: "n", head: "Count", num: true, cell: (r: { n: number }) => String(r.n) }];
const render = (cards?: boolean | "always") => renderToString(createElement(Table, { rows, cols, rowKey: (r: { id: string }) => r.id, cards }));

describe("Table's cards", () => {
  test("on a phone by default, at every width with always, never with false", () => {
    expect(render()).toContain('<table class="data cards">');
    expect(render("always")).toContain('<table class="data cards always">');
    expect(render(false)).toContain('<table class="data">');
  });
  test("every cell but the lead says its column", () => {
    const html = render("always");
    expect(html).toContain('<td class="lead">a</td>');
    expect(html).toContain('<td class="num" data-k="Count">1</td>');
  });
});
