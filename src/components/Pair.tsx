// Two pictures side by side with their captions, before and after, the photograph and the stack, the picture and as
// the NES draws it; stacked one over the other on a phone. Each side is whatever the app draws (an img, a canvas).
// From an app's board files, an app's .astro-pair, an app's .pair and an app's .tb-side. The class is .fig-pair, not
// .pair, so the apps' own .pair is left alone until they drop it.
import type { ReactNode } from "react";

export function Pair({ a, b, captions, label }: { a: ReactNode; b: ReactNode; captions: [string, string]; label?: string }) {
  return (
    <div className="fig-pair" role={label ? "group" : undefined} aria-label={label}>
      <figure>{a}<figcaption>{captions[0]}</figcaption></figure>
      <figure>{b}<figcaption>{captions[1]}</figcaption></figure>
    </div>
  );
}
