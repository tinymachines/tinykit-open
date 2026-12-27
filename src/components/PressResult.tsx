// The line beside a press that says what came of it: a failure is an alert, as every failure on a kit page is; what
// came of a press that worked is a polite status.
import type { PressResult as Result } from "../lib/press";

export function PressResult({ result }: { result: Result }) {
  if (!result) return null;
  return result.failed
    ? <span className="work-result failed" role="alert">{result.text}</span>
    : <span className="work-result" role="status" aria-live="polite">{result.text}</span>;
}
