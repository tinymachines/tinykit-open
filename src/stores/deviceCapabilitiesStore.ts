/**
 * Device Capabilities Store
 *
 * Zustand store for persisting user preferences for device capabilities.
 * User can toggle capabilities on/off, and preferences persist to localStorage.
 *
 * The store is made on first use, not when this file loads: its storage key carries the app's prefix
 * (defineApp), which may not be defined yet when an app's first file imports a kit module.
 */

import { create } from "zustand";
import { key } from "../app";
import { persist, createJSONStorage } from "zustand/middleware";
import type { CapabilityId } from "../types/deviceCapabilities";

interface DeviceCapabilitiesStore {
  userPreferences: Record<CapabilityId, boolean>;
  setCapabilityEnabled: (id: CapabilityId, enabled: boolean) => void;
  resetPreferences: () => void;
}

const defaultPreferences: Record<CapabilityId, boolean> = {
  location: true,
  camera: true,
  microphone: true,
  notifications: true,
  persistentStorage: true,
  haptics: true,
  network: true,
  wakeLock: true,
};

type Store = ReturnType<typeof make>;
let store: Store | null = null;
const make = () =>
  create<DeviceCapabilitiesStore>()(
    persist(
      (set) => ({
        userPreferences: { ...defaultPreferences },

        setCapabilityEnabled: (id, enabled) =>
          set((state) => ({
            userPreferences: {
              ...state.userPreferences,
              [id]: enabled,
            },
          })),

        resetPreferences: () =>
          set({
            userPreferences: { ...defaultPreferences },
          }),
      }),
      {
        name: key("device-capabilities"),
        storage: createJSONStorage(() => localStorage),
        partialize: (state) => ({
          userPreferences: state.userPreferences,
        }),
      }
    )
  );
const get = (): Store => (store ??= make());

type Hook = { (): DeviceCapabilitiesStore; <T>(selector: (s: DeviceCapabilitiesStore) => T): T; getState: Store["getState"]; setState: Store["setState"]; subscribe: Store["subscribe"] };
export const useDeviceCapabilitiesStore: Hook = Object.assign(
  (<T,>(selector?: (s: DeviceCapabilitiesStore) => T) => (selector ? get()(selector) : get()())) as Hook,
  { getState: () => get().getState(), setState: ((...a: Parameters<Store["setState"]>) => get().setState(...a)) as Store["setState"], subscribe: ((...a: Parameters<Store["subscribe"]>) => get().subscribe(...a)) as Store["subscribe"] },
);
