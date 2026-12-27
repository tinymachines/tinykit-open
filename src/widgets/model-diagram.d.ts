// Types for widgets/model-diagram.js (plain JavaScript): a model's architecture drawn from one YAML description.
import type { Scene } from "./vector/scene.js";

export type Layer =
  | { kind: "norm"; type: string; bias?: boolean }
  | {
    kind: "attn"; mats: string[]; heads?: number; kvHeads?: number;
    /** Each head's width, a norm on q and k, the mask, q, k and v as one matrix (mats then [one] or [one, out]) */
    headSize?: number; qkNorm?: string; mask?: "causal"; fused?: boolean; bias?: boolean;
  }
  | { kind: "ffn"; mats: string[]; act?: string; inner?: number; bias?: boolean }
  | { kind: "add" };
export interface Model {
  name: string;
  /** how many times the block repeats */
  blocks: number;
  /** one block's layers, in the order the data goes through them */
  layers: Layer[];
  /** whether the model's own weights are frozen; null when the description does not say */
  frozen: boolean | null;
  /** alpha and the blocks they are in: all of them when blocks is not given */
  adapters: { on: string[]; rank: number; alpha?: number; blocks?: number[] } | null;
  /** what the data flow's arrows carry, as it is written on them */
  shape?: string;
  // v0.3.297, each only when the description gives it
  bias?: boolean;
  /** a share, more than 0 and less than 1 */
  dropout?: number;
  positions?: { kind: "rope" | "learned" | "none"; context?: number; size?: string };
  /** inputs summed into one embedding (each a table, its entries when given), the vocabulary, tied to the head */
  embed?: { fields?: { name: string; entries?: number }[]; vocab?: number; tied?: boolean };
  /** what the head puts out, as it is written on its arrow */
  head?: { out: string };
  /** the final norm's kind, when not the block's */
  finalNorm?: string;
  /** what it is doing now: training (at a step, of so many) or only answering (the adapters then drawn frozen) */
  now?: { doing: "training" | "answering"; step?: number; of?: number; stage?: string };
}
/** What was wrong. key: the key's path (block[1].attn.heads), "" when the text is not YAML; the message names it too. */
export interface Problem { key: string; message: string }
/** text to what it says: Bun.YAML.parse, or any YAML 1.2 reader */
export type ReadYAML = (text: string) => unknown;
/** the words the drawing writes about what the model is doing now and what its fills mean: step and
 *  stepOf are patterns with {step} and {of}; answeringBrief ends the picture's name for a reader */
export interface Words { training: string; answering: string; answeringBrief: string; step: string; stepOf: string; frozen: string; trained: string }
export interface View { zoom?: "model" | "block"; width?: number; words?: Partial<Words> | null }

export function parse(text: string, yaml: ReadYAML): { model: Model | null; problems: Problem[] };
export function sceneOf(model: Model, view?: View): Scene;
export function read(text: string, yaml: ReadYAML, view?: View): { ok: boolean; model: Model | null; problems: Problem[]; svg: string };
export const CSS: string;
export const WIDTH: number;
/** the words in English */
export const WORDS: Words;
