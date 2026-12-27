// What the Chrome passes say when a page did not render (bin/pagedata.ts notRendered, openAgain), so a network error
// or the spark's "could not start" is named rather than "nothing on it", and a page met by the network is opened a
// second time; and kit serve's page policy, the one nginx sends (bin/csp.ts servedPolicy).
import { describe, expect, test } from "bun:test";
import { notRendered, openAgain } from "../bin/pagedata";
import { CSP_REPORT, cspLine, cspPolicy, servedPolicy } from "../bin/csp";

const ok = { status: () => 200 }, look = (o: Partial<{ notHere: boolean; text: number; stuck: string }> = {}) => ({ notHere: false, text: 12, stuck: "", ...o });

describe("why a page did not render", () => {
  test("drawn: no cause", () => expect(notRendered(ok, look(), [], [])).toBe(""));
  test("blank with no network error: nothing on it, as before", () => expect(notRendered(ok, look({ text: 0 }), [], [])).toBe("nothing on it"));
  test("blank after a network error: the error is named", () =>
    expect(notRendered(ok, look({ text: 0 }), [], ["/assets/index-a.js net::ERR_CONNECTION_RESET"])).toBe("nothing on it after a network error: /assets/index-a.js net::ERR_CONNECTION_RESET"));
  test("the spark's could-not-start is not the page drawn, and its cause is named", () =>
    expect(notRendered(ok, look({ text: 0, stuck: "Failed to fetch dynamically imported module" }), [], ["/assets/index-a.js net::ERR_CERT_VERIFIER_CHANGED"]))
      .toBe('shows "The page could not start" (Failed to fetch dynamically imported module; /assets/index-a.js net::ERR_CERT_VERIFIER_CHANGED)'));
  test("did not open, an error status, Not here and a script error come first, as before", () => {
    expect(notRendered("Error: net::ERR_CERT_VERIFIER_CHANGED at x", look(), [], [])).toBe("did not open: Error: net::ERR_CERT_VERIFIER_CHANGED at x");
    expect(notRendered({ status: () => 502 }, look({ text: 0 }), [], ["/ net::ERR_X"])).toBe("answered 502");
    expect(notRendered(ok, look({ notHere: true }), ["boom"], [])).toBe("shows Not here");
    expect(notRendered(ok, look({ text: 0 }), ["boom"], [])).toBe("a script error: boom");
  });
});

describe("which pages are opened a second time", () => {
  test("one that did not open, could not start, or was blank after a network error", () => {
    expect(openAgain("Error: net::ERR_CERT_VERIFIER_CHANGED", look(), [])).toBe(true);
    expect(openAgain(ok, look({ text: 0, stuck: "x" }), [])).toBe(true);
    expect(openAgain(ok, look({ text: 0 }), ["/a.js net::ERR_X"])).toBe(true);
  });
  test("not one that was blank with the network fine, or answered an error, or fell over in its own script", () => {
    expect(openAgain(ok, look({ text: 0 }), [])).toBe(false);
    expect(openAgain({ status: () => 404 }, look(), [])).toBe(false);
    expect(openAgain(ok, look(), [])).toBe(false);
  });
});

describe("kit serve's page policy", () => {
  test("kit serve sends the policy nginx sends, its report address included, so kit live against it passes", () => {
    expect(servedPolicy(["data.example.org"], "serve")).toBe(cspPolicy(["data.example.org"]));
    expect(servedPolicy(["data.example.org"], "serve")).toContain(`report-uri ${CSP_REPORT}`);
    expect(cspLine(["data.example.org"])).toContain(servedPolicy(["data.example.org"], "serve"));
  });
  test("under kit check: no report address (violations are read in the page), and the run's own sources", () => {
    expect(servedPolicy(["data.example.org"], "check", ["ws://127.0.0.1:9"])).toBe(cspPolicy(["data.example.org"], null, ["ws://127.0.0.1:9"]));
    expect(servedPolicy(["data.example.org"], "check")).not.toContain("report-uri");
  });
});
