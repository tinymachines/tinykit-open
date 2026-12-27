// One of a few choices, as components/Window shows them, and the choice read back from the address.
import { here } from "./vignette";
export interface Choice<V extends string | number> { value: V; label: string }

/** the choice kept in the address under `param`, if it is one of `choices`, else `fallback` */
export function chosen<V extends string | number>(param: string, choices: Choice<V>[], fallback: V): V {
  const raw = new URLSearchParams(here().search).get(param);
  return choices.find((c) => String(c.value) === raw)?.value ?? fallback;
}
