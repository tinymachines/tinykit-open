// Types for vite/doorplace.js: plain JavaScript so an app's vite.config.ts can load it in Node.
import type { DoorPage } from "../src/lib/doors";
/** the page it comes straight after, or straight before, by its address */
export type Place = { after: string } | { before: string };
/** a door's own pages with the page files' among them, each that names a place there and the rest last */
export declare function placed(own: readonly DoorPage[], made: readonly DoorPage[], places: Readonly<Record<string, Place>>): DoorPage[];
