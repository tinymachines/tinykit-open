// The widgets as JSX elements, so a React page can use them with checked attributes.
// Attributes are strings, as on any HTML element; an `on<event>` prop listens for that event.
import type { DetailedHTMLProps, HTMLAttributes } from "react";

/** A row under <tc-pick>: progress 0..1 while it goes, or a state with a note. */
export interface PickItem { name: string; size?: number; progress?: number; state?: "done" | "failed" | "waiting"; note?: string }
/** One choice of a <tc-param>: its value, and the words shown for it (the value when left out). */
export interface ParamOption { value: string; label?: string }

type El<T> = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & T;

declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- a JSX augmentation has no other form
  namespace JSX {
    interface IntrinsicElements {
      "tc-dial": El<{ min?: string; max?: string; step?: string; value?: string; label?: string; unit?: string }>;
      "tc-hold": El<{ duration?: string; onconfirm?: (e: Event) => void }>;
      "tc-feynman": El<{ starter?: string; gallery?: boolean }>;
      "tc-param": El<{ name?: string; label?: string; value?: string; options?: (ParamOption | string)[] | string; disabled?: boolean; onchange?: (e: Event) => void }>;
      "tc-params": El<{ template?: string; more?: boolean; onchange?: (e: Event) => void }>;
      "tc-cel": El<{ path?: string; vectors?: boolean; track?: string; src?: string; tilt?: boolean; character?: unknown; ontap?: (e: CustomEvent) => void; ongrab?: (e: CustomEvent<{ x: number; y: number }>) => void; onrelease?: (e: CustomEvent<{ vx: number; vy: number }>) => void; oncontact?: (e: CustomEvent<{ el: HTMLElement }>) => void; onstate?: (e: CustomEvent<{ state: string }>) => void }>;
      "tc-reader": El<{ heading?: string; kicker?: string; size?: string | number; light?: string | number; warm?: string | number; night?: boolean }>;
      "tc-pick": El<{ label?: string; accept?: string; multiple?: boolean; camera?: boolean; items?: PickItem[]; onpick?: (e: CustomEvent<{ files: File[] }>) => void }>;
      "tc-compass": El<{ heading?: string }>;
      "tc-level": El<{ pitch?: string; roll?: string }>;
      "tc-gyro": El<object>;
      "tc-accel": El<object>;
      "tc-scrub": El<{ label?: string; one?: string; many?: string; format?: "day" | "clock"; bin?: string | number; end?: string | number; page?: string | number; oninput?: (e: CustomEvent<{ index: number; t: string | number; v: number }>) => void }>;
      "tc-ticker": El<{ label?: string; speed?: string; "no-label"?: boolean }>;   // React 19 sets true as the empty attribute and drops false
      "tc-gps": El<{ off?: string }>;
      "tc-motion": El<{ off?: string }>;
      "tc-sound": El<{ off?: string }>;
      "tc-camera-light": El<{ off?: string }>;
      "tc-battery": El<{ off?: string }>;
      "tc-network": El<{ off?: string }>;
      "tc-clock": El<{ off?: string }>;
      "tc-wake": El<{ off?: string }>;
      "tc-torch": El<{ off?: string }>;
      "tc-nfc": El<{ off?: string }>;
      "tc-look": El<{ fov?: string; off?: string; labels?: "always" | "tap" | "never"; "zoom-max"?: string; "zoom-min"?: string; onlook?: (e: CustomEvent<{ az: number; alt: number }>) => void; onzoom?: (e: CustomEvent<{ zoom: number }>) => void; onreset?: (e: Event) => void; ground?: "off" | "shade" | "solid"; onground?: (e: CustomEvent<{ ground: "off" | "shade" | "solid" }>) => void; smooth?: string; level?: "on" | "off"; onlevel?: (e: CustomEvent<{ level: "on" | "off" }>) => void; bar?: "slot"; avoid?: string; read?: "off" }>;
      "tc-measure": El<{ onmeasure?: (e: CustomEvent<{ stretches: number[] }>) => void }>;
      "tc-scan": El<{ off?: string; reader?: "kit"; onscan?: (e: CustomEvent<{ text: string; via: "phone" | "kit"; version: number | null; level: string | null }>) => void }>;
      "tc-doors": El<{ open?: boolean; onpick?: (e: CustomEvent<{ href: string }>) => void; onzoom?: (e: CustomEvent<{ zoom: number }>) => void; onmode?: (e: CustomEvent<{ mode: "light" | "dark" | "auto" }>) => void; onpair?: (e: CustomEvent<{ id: string }>) => void; onlang?: (e: CustomEvent<{ lang: string }>) => void; onshare?: (e: Event) => void; onsignin?: (e: Event) => void; onclose?: (e: Event) => void }>;
    }
  }
}

export {};
