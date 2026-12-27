// lib/copy's useCopy in a build's render: no reader, no window. The hook needs a server snapshot or React refuses it;
// the words are English.
import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { useCopy } from "../src/lib/copy";

function Words() { const t = useCopy(); return createElement("p", null, t("kit.ago.now")); }

describe("useCopy at build time", () => {
  test("renders English without a window", () => {
    expect(renderToString(createElement(Words))).toBe("<p>just now</p>");
  });
});

// An address may ask for a language, ?hl=es, for that view only; the agent page's alternates point there. A language
// with no container is passed over.
describe("?hl= picks the view's language", () => {
  test("es where there is a container, English otherwise", async () => {
    const { t, defineCopy } = await import("../src/lib/copy");
    defineCopy("es", { app: { hello: "Hola" } }, { name: "Español" });   // the app offers Spanish
    const g = globalThis as { location?: { search: string } };
    const was = g.location;
    try {
      g.location = { search: "?hl=es" };
      expect([t("kit.ago.now"), t("app.hello")]).toEqual(["ahora mismo", "Hola"]);
      g.location = { search: "?hl=xx" };
      expect(t("kit.ago.now")).toBe("just now");
      g.location = { search: "" };
      expect(t("kit.ago.now")).toBe("just now");
    } finally { g.location = was; }
  });
  test("the keys asked for are recorded only when the check asks", async () => {
    const { t } = await import("../src/lib/copy");
    const g = globalThis as { __kitWordsAsked?: Set<string> };
    t("kit.ago.now");
    expect(g.__kitWordsAsked).toBeUndefined();
    g.__kitWordsAsked = new Set();
    try { t("kit.ago.now"); expect([...g.__kitWordsAsked]).toEqual(["kit.ago.now"]); } finally { delete g.__kitWordsAsked; }
  });
});
