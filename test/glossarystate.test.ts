// The glossary helper's switch (lib/glossarystate.ts): off until it is turned on; the app's own is a preference of
// the kit's store, scope "app", so it is this reader's for this app; any other scope is kept nowhere.
import { expect, test } from "bun:test";
import { defineApp } from "../src/app";
import { glossaryOn, scopeOf } from "../src/lib/glossarystate";

defineApp({ name: "glossarystate", title: "Glossary state", tagline: "t", site: "https://example.invalid", logo: "/logo.svg" } as Parameters<typeof defineApp>[0]);

test("the app's own is the kit's preference glossary, of the app's scope, and off until it is turned on", () => {
  expect([glossaryOn.key, glossaryOn.scope, glossaryOn.get(), glossaryOn.isSet()]).toEqual(["glossary", "app", false, false]);
  const s = scopeOf();
  expect(scopeOf("app")).toBe(s);
  expect(s.get()).toEqual({ on: false, ready: false, found: [], stats: null, problem: "" });
  let told = 0;
  const off = s.subscribe(() => { told++; });
  s.turn(true);                       // the button: the reader's choice is kept as the preference
  expect([glossaryOn.get(), glossaryOn.isSet(), s.get().on, told]).toEqual([true, true, true, 1]);
  glossaryOn.set(false);              // the preference changed elsewhere (the account, another tab): the scope follows
  expect([s.get().on, told]).toEqual([false, 2]);
  expect(() => glossaryOn.set("yes" as unknown as boolean)).toThrow();
  off();
  s.turn(true);
  expect(told).toBe(2);
  glossaryOn.reset();
  expect([glossaryOn.get(), s.get().on]).toEqual([false, false]);
});

test("another scope is on or off by itself, and says nothing to the app's", () => {
  const zoo = scopeOf("zoo-test");
  expect(zoo.get().on).toBe(false);
  zoo.turn(true);
  expect([zoo.get().on, scopeOf().get().on, glossaryOn.isSet()]).toEqual([true, false, false]);
  zoo.turn(false);
  expect(zoo.get().on).toBe(false);
});

test("what the page has is told to whoever listens, and a term is shown by the part that reads the page", () => {
  const s = scopeOf("zoo-test-2"), seen: number[] = [];
  s.subscribe(() => { seen.push(s.get().found.length); });
  s.publish({ ready: true, found: [{ id: "lora", term: "LoRA", count: 2 }] });
  expect(seen).toEqual([1]);
  expect(s.get()).toMatchObject({ on: false, ready: true, problem: "" });
  expect(s.show("lora")).toBe(false);   // nothing reads a page yet
  const asked: string[] = [];
  s.shower = (id) => { asked.push(id); return id === "lora"; };
  expect([s.show("lora"), s.show("rank"), asked]).toEqual([true, false, ["lora", "rank"]]);
  s.publish({ ready: false, found: [], problem: "terms[0].def: this is missing." });
  expect(s.get()).toMatchObject({ ready: false, found: [], problem: "terms[0].def: this is missing." });
});
