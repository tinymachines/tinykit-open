// Types for widgets/feynman-sm.js: the Standard Model's particles and allowed vertices, the one copy.
import type { AllowedVertex, Particle, Theory } from "./feynman";
export const PARTICLES: Particle[];
export const ALIASES: Record<string, [string, boolean]>;
export const SM: Theory & { vertices: AllowedVertex[] };
export function key(legs: string[]): string;
/** How two particles couple, from the vertex table: `vertex`, some vertex has both; `through`, the bosons both meet. */
export function coupled(a: string, b: string, theory?: Theory): { vertex: boolean; through: string[] };
/** The spec's seven starter diagrams, as text. */
export const STARTERS: { id: string; text: string }[];
