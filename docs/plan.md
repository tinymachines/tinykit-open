# Plans: a workflow as one clean diagram

`lib/plan.ts` draws a plan from plain data; `components/Plan` puts it on a page; `kit plan` writes it as a file.
Mermaid draws for nobody: a fixed font, hairline arrows, boxes sized to the text. This sizes text to the kit's
measures, wraps it, uses the kit's tokens, and keeps to the few shapes a plan needs.

## The data

```ts
import type { Plan } from "@tinymachines/kit/lib/plan";
const PLAN: Plan = {
  title: "A change goes live",
  subtitle: "the loop every app on the kit runs",
  lanes: { you: "You", kit: "The kit", host: "The host" },   // where a step happens; colours follow this order
  steps: [
    { id: "change", title: "Change the app", detail: "A page, the config, the check.", lane: "you" },
    { title: "Check", lane: "kit", code: "bun run check",
      gate: { pass: "ALL OK", fail: "fix it", back: "change" } },                 // a check: fail returns to `change`
    { title: "Put it online", parallel: [                                           // at once: side by side, or stacked on a phone
      { title: "Deploy", lane: "kit", code: "bun run deploy" },
      { title: "Live check", lane: "host", code: "bun run scripts/check-site.ts https://host" } ] },
    { title: "Push", lane: "you", code: "git push" },
  ],
};
```

A step: `title`, `detail` (a sentence or two, wrapped), `lane`, `state` (where the work stands, below), `code` (one command per line, wrapped to the box),
`gate` (what passing and failing mean; `back` names the step the work returns to, drawn as a dashed rail on the
right), `id` (only when a gate names it). A `parallel` group has its own `title`. Steps are numbered in reading
order; a parallel group's are 3a, 3b.

## Where the work stands

A step's `state` draws a plan with the work on it, a book's path or a job's, by shape and a word, never colour alone:

- `done`: a tick in place of the number, the words quieter.
- `here`: the card's edge drawn heavy in ink.
- `next`: the card outlined in the first lane colour.
- `waiting`: a dashed edge, the words quieter.

Each card says its state in a word on the title line, beside the lane: the kit's *Done*, *Now*, *Next*, *Waiting*,
or the app's own through `states` (`states: { here: "Here", waiting: "Later" }`). The drawing's label for a screen
reader counts the steps done and names the one now. A plan with no state draws as before.

## On a page

```tsx
import { Plan } from "@tinymachines/kit/components/Plan";
<Plan plan={PLAN} />           // the width it has; the page's tokens, so the reader's theme reaches it
<Plan plan={PLAN} width={480} />
```

## As a file

```bash
kit plan plan.ts --out plan.svg                     # paper, 640 wide
kit plan plan.json --theme night --width 480 > plan.svg
```
The file exports the plan (`default`, `PLAN` or `plan`; a `.json` file is the plan). The drawing carries the kit's
built-in Paper or Night colours and its font stacks, so it reads on GitHub and in a document with nothing else.

## What it does not do

Arbitrary graphs. A plan is a sequence with checks and parallel stretches, which is what a workflow is; a diagram
that needs crossing arrows is two plans.
