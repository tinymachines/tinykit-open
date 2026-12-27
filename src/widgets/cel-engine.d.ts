// Types for widgets/cel-engine.js (plain JavaScript), so a page in TypeScript can drive the engine without casting it
// (world declared these by hand). Only what a page touches: the engine, a character, the root's state, the named root
// paths (add your own to CelEngine.paths), and the goal escort and perch steer to.
export interface CelRoot { x: number; y: number; vx: number; vy: number; air?: number; th?: number; face?: number; [k: string]: unknown }
export type CelPath = (c: CelRoot, env: unknown, dt: number, p: Record<string, number>, ch: CelCharacter) => CelRoot;
/** a node's link: what it returns (th, sx, sy and anything it keeps for itself) is laid over the node */
export type CelLink = (n: Record<string, unknown>, c: CelRoot, env: unknown, dt: number, p: Record<string, unknown>, ch: CelCharacter) => Record<string, unknown>;
export interface CelCharacter {
  c: CelRoot;
  sm: { name: string; cur?: string; from?: string; age?: number };
  pathName: string;
  radius: number;
  /** where escort steers and perch holds, in the viewport's pixels; the page sets it */
  goal?: { x: number; y: number };
  setPath(name: string): CelCharacter;
  transition(state: string): void;
  on(event: string, fn: (detail: unknown) => void): CelCharacter;
}
export interface CelEngineOptions { track?: string; viewport?: Element | null; root?: Element; mount?: Element; zIndex?: number; debug?: boolean;
  /** with a viewport: cut the overlay to it, so a character past its edge is out of sight */
  clip?: boolean }
declare class CelEngine {
  constructor(opts?: CelEngineOptions);
  spawn(def: unknown, opts: { x: number; y: number; [k: string]: unknown }): CelCharacter;
  start(): CelEngine;
  stop(): CelEngine;
  frame(dt?: number): CelEngine;
  destroy(): void;
  characters: CelCharacter[];
  static paths: Record<string, CelPath>;
  static links: Record<string, CelLink>;
}
export default CelEngine;
