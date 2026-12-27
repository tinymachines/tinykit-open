// A wrap: a domain's own set of widgets laid over the kit's. A page asks for its widgets by role (a dial, a switch, a
// lamp, a choice, the panel that holds them) through useWidgets(), and gets the wrap's where the wrap has one and the
// kit's own (components/WrapWidgets) where it does not. The page says what the controls are and what they do; the
// wrap says what they look like. A wrap brings its own tokens too (a pedal's paint and silkscreen), scoped to its
// panel, so the kit's themes go on governing everything around it.
//
// From an app's stomp box. A wrap is code (components), so an app keeps its wraps in its own src, not in app.config.
// components/WrapPicker offers the reader the app's wraps and the kit's own, the pick kept in this browser.
import { createContext, createElement, useContext, useSyncExternalStore, type ComponentType, type ReactNode } from "react";
import { key } from "../app";
import { WrapChoice, WrapDial, WrapLamp, WrapPanel, WrapPick, WrapScreen, WrapSwitch, WrapTrim } from "../components/WrapWidgets";

/** A number from 0 to 1 a hand turns: a pedal's knob, a dial. The kit's shows it 0 to 10, as knobs are marked. */
export interface DialProps { label: string; value: number; onChange(v: number): void; size?: number }
/** On or off, pressed: a footswitch, a toggle. */
export interface SwitchProps { label: string; on: boolean; onToggle(): void }
/** A light that says on or off: an LED. `label` is what it means when lit. */
export interface LampProps { label: string; on: boolean }
/** One of a few: a selector. */
export interface ChoiceProps { label: string; options: { id: string; label: string }[]; value: string | null; onPick(id: string): void }
/** One of many: a choice too long for a selector. `sub` is an optional second line;
 *  `finish` names the thing each option is (a circuit's slug), for a wrap to dress it; the kit's own ignores it. */
/** A display holding a figure the page draws: children are its canvas or svg.
 *  `finish` names the thing it belongs to, for a wrap to dress it. */
export interface ScreenProps { title: string; sub?: string; finish?: string; children: ReactNode }
/** A value with a unit, from a range: `log` for a range that spans orders
 *  of magnitude, `step` for one that moves in fixed steps, `format` to say a value in the app's own way. */
export interface TrimProps { label: string; value: number; min: number; max: number; log?: boolean; step?: number; unit?: string; format?(v: number): string; onChange(v: number): void }
export interface PickProps { label: string; options: { id: string; label: string; sub?: string; finish?: string }[]; value: string | null; onPick(id: string): void }
/** What holds the controls. `finish` names the thing it is (a circuit's slug, say): a wrap may dress each its own way. */
export interface PanelProps { title: string; sub?: string; finish?: string; knobs: ReactNode; controls?: ReactNode; foot?: ReactNode }

export interface Widgets {
  Dial: ComponentType<DialProps>;
  Switch: ComponentType<SwitchProps>;
  Lamp: ComponentType<LampProps>;
  Choice: ComponentType<ChoiceProps>;
  Pick: ComponentType<PickProps>;
  Screen: ComponentType<ScreenProps>;
  Trim: ComponentType<TrimProps>;
  Panel: ComponentType<PanelProps>;
}

export interface Wrap {
  /** kept in the browser as the reader's pick; "kit" is the kit's own */
  id: string;
  /** what the reader picks it by */
  name: string;
  /** the roles it overrides; the rest stay the kit's */
  widgets: Partial<Widgets>;
}

/** The kit's own widget for each role, in the kiosk vocabulary. */
export const DEFAULTS: Widgets = { Dial: WrapDial, Switch: WrapSwitch, Lamp: WrapLamp, Choice: WrapChoice, Pick: WrapPick, Screen: WrapScreen, Trim: WrapTrim, Panel: WrapPanel };

/** The id of the kit's own widgets, as a pick. */
export const KIT = "kit";

const Scope = createContext<Widgets>(DEFAULTS);

/** Lay a wrap over the widgets of everything inside. No wrap: the kit's own. */
export function WrapScope({ wrap, children }: { wrap: Wrap | null; children: ReactNode }) {
  return createElement(Scope.Provider, { value: wrap ? { ...DEFAULTS, ...wrap.widgets } : DEFAULTS }, children);
}

/** The widgets in force here. */
export function useWidgets(): Widgets { return useContext(Scope); }

// the reader's pick, kept in this browser under the app's prefix: `slot` is "wrap" for the app's, another for a
// page that offers wraps of its own (the zoo's is "zoo.wrap")
const subs = new Set<() => void>();
const read = (slot: string): string => { try { return localStorage.getItem(key(slot)) ?? ""; } catch { return ""; } };
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

/** Which wrap the reader has picked, by id (KIT for the kit's own); `fallback` until they pick. */
export function useWrapPick(fallback: string, slot = "wrap"): [string, (id: string) => void] {
  const v = useSyncExternalStore(subscribe, () => read(slot), () => "");
  const pick = (id: string) => { try { localStorage.setItem(key(slot), id); } catch { /* private mode */ } subs.forEach((f) => f()); };
  return [v || fallback, pick];
}

/** The wrap the reader has picked from `wraps`, or null for the kit's own (or a pick no longer offered). */
export function useWrap(wraps: Wrap[], fallback: string, slot = "wrap"): Wrap | null {
  const [id] = useWrapPick(fallback, slot);
  return wraps.find((w) => w.id === id) ?? null;
}
