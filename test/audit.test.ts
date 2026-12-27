// `bun audit` in kit check (bin/audit.ts): a count line always, a NOTE only for a high or critical
// advisory on a package in `dependencies`.
import { expect, test } from "bun:test";
import { auditSummary } from "../bin/audit";

const a = (severity: string, title = "t") => ({ severity, title, url: "https://example.test/adv" });

test("nothing found says so", () => {
  expect(auditSummary({})).toEqual({ line: "bun audit: no known advisories", notes: [] });
});

test("the count line orders the severities and never fails", () => {
  const r = auditSummary({ "fast-uri": [a("moderate"), a("low")], deepmerge: [a("low")], zod: [a("high")] });
  expect(r.line).toBe("bun audit: 4 findings (1 high, 1 moderate, 2 low), a measurement, not a gate");
  expect(r.notes).toEqual([]); // none of them is in dependencies
});

test("a high or critical advisory on a shipped package is a NOTE; moderate is not", () => {
  const r = auditSummary({ "maplibre-gl": [a("critical", "XSS sanitizer bypass")], katex: [a("moderate")] }, { "maplibre-gl": "5.24.0", katex: "0.16.9" });
  expect(r.line).toBe("bun audit: 2 findings (1 critical, 1 moderate), a measurement, not a gate");
  expect(r.notes).toEqual(["NOTE maplibre-gl 5.24.0 ships to the browser and has a critical advisory: XSS sanitizer bypass (https://example.test/adv)"]);
});

test("one finding is singular", () => {
  expect(auditSummary({ x: [a("low")] }).line).toBe("bun audit: 1 finding (1 low), a measurement, not a gate");
});
