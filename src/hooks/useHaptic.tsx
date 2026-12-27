/**
 * Haptic feedback hook
 *
 * iOS Safari does not support navigator.vibrate().
 * This hook provides a fallback using the iOS 18+ checkbox switch workaround.
 * Integrates with Device Capabilities for user preference management.
 */

import { useCallback, useRef } from "react";
import { useDeviceCapability } from "./useDeviceCapability";

type HapticPattern =
  | "light"
  | "medium"
  | "heavy"
  | "selection"
  | "success"
  | "warning"
  | "error";

export function useHaptic() {
  const hapticsCapability = useDeviceCapability("haptics");
  const checkboxRef = useRef<HTMLInputElement | null>(null);

  const supportsVibrate =
    typeof navigator !== "undefined" && "vibrate" in navigator;

  const vibrate = useCallback(
    (pattern: HapticPattern = "light") => {
      if (!hapticsCapability.isUsable) return;

      const patterns: Record<HapticPattern, number | number[]> = {
        light: 10,
        medium: 20,
        heavy: 30,
        selection: 5,
        success: [10, 50, 10],
        warning: [20, 50, 20],
        error: [30, 50, 30, 50, 30],
      };

      if (supportsVibrate) {
        navigator.vibrate(patterns[pattern]);
      } else {
        if (checkboxRef.current) {
          checkboxRef.current.checked = !checkboxRef.current.checked;
        }
      }
    },
    [hapticsCapability.isUsable, supportsVibrate]
  );

  const setCheckboxRef = useCallback((el: HTMLInputElement | null) => {
    checkboxRef.current = el;
  }, []);

  return {
    vibrate,
    supportsVibrate,
    isEnabled: hapticsCapability.userEnabled,
    isUsable: hapticsCapability.isUsable,
    toggle: hapticsCapability.toggle,
    setCheckboxRef,
    HiddenCheckbox: () => (
      <input
        ref={setCheckboxRef}
        type="checkbox"
        style={{
          position: "absolute",
          opacity: 0,
          pointerEvents: "none",
          width: 0,
          height: 0,
        }}
        aria-hidden="true"
        tabIndex={-1}
      />
    ),
  };
}
