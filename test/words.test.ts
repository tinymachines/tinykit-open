// The small pure helpers an app's pages lean on: an error carried on after a colon (lib/words), the words of a search
// marked in free text (lib/typeahead wordRanges), a path with some query keys set (lib/router withQuery) and the
// browser's online word where there is no browser (hooks/useOnline isOnline).
import { describe, expect, test } from "bun:test";
import { carryOn } from "../src/lib/words";
import { wordRanges } from "../src/lib/typeahead";
import { withQuery } from "../src/lib/router";
import { isOnline } from "../src/hooks/useOnline";

describe("carryOn", () => {
  test("a common first word lowered, a name kept, the closing full stop gone", () => {
    expect(carryOn("The transcript service did not answer.")).toBe("the transcript service did not answer");
    expect(carryOn(new Error("That is larger than Relay will bring."))).toBe("that is larger than Relay will bring");
    expect(carryOn("It's gone.")).toBe("it's gone");
    expect(carryOn("Relay's service did not answer.")).toBe("Relay's service did not answer");
    expect(carryOn("YouTube said no.")).toBe("YouTube said no");
    expect(carryOn("NVD is slow")).toBe("NVD is slow");
    expect(carryOn("the other end said no.")).toBe("the other end said no");
    expect(carryOn("Theodore said so.")).toBe("Theodore said so");
  });
});

describe("wordRanges", () => {
  const cut = (t: string, ws: string[]) => wordRanges(t, ws).map(([a, b]) => t.slice(a, b));
  test("every word, every place, case and accents ignored, the text's own letters kept", () => {
    expect(cut("The Café by the café", ["cafe"])).toEqual(["Café", "café"]);
    expect(cut("Measure the shore, and the SHORE again", ["shore", "the"])).toEqual(["the", "shore", "the", "SHORE"]);
    // inside a word too, as the search finds it
    expect(cut("then", ["the"])).toEqual(["the"]);
    expect(wordRanges("abc", [])).toEqual([]);
    expect(wordRanges("abc", ["", "  "])).toEqual([]);
  });
  test("overlapping and touching matches merge, sorted", () => {
    expect(wordRanges("shoreline", ["shore", "reline"])).toEqual([[0, 9]]);
    expect(wordRanges("abab", ["ab"])).toEqual([[0, 4]]);
  });
  test("an accent written as its own mark goes with its letter; a letter outside the basic plane is kept whole", () => {
    expect(cut("Cafe\u0301 noir", ["cafe"])).toEqual(["Cafe\u0301"]);
    expect(cut("a \u{1D49C}b c", ["\u{1D49C}b"])).toEqual(["\u{1D49C}b"]);
  });
});

describe("withQuery", () => {
  test("sets, replaces and removes keys, keeping the rest", () => {
    expect(withQuery({ s: "two words", ch: null }, "/osint/youtube?ch=x&v=1")).toBe("/osint/youtube?v=1&s=two+words");
    expect(withQuery({ v: null }, "/a?v=1")).toBe("/a");
    expect(withQuery({ t: 42 }, "/a")).toBe("/a?t=42");
    expect(withQuery({ q: "" }, "/a?q=x&r=1")).toBe("/a?r=1");
  });
});

describe("isOnline", () => {
  test("true where the browser does not say it is offline", () => {
    expect(isOnline()).toBe(true);
  });
});
