/**
 * useDeviceCapability Hook
 *
 * Convenience hook for components needing access to a specific device capability.
 * Provides the capability state plus helper methods for requesting permissions.
 */

import { useDeviceCapabilities } from "../contexts/DeviceCapabilitiesContext";
import type { CapabilityId, CapabilityState } from "../types/deviceCapabilities";

interface UseDeviceCapabilityReturn extends CapabilityState {
  /** Whether the capability is fully usable (supported, permitted, and user-enabled) */
  isUsable: boolean;
  /** Request permission for this capability */
  request: () => Promise<boolean>;
  /** Toggle this capability on/off */
  toggle: () => Promise<void>;
}

export function useDeviceCapability(
  id: CapabilityId
): UseDeviceCapabilityReturn {
  const {
    getCapability,
    isCapabilityUsable,
    requestPermission,
    toggleCapability,
  } = useDeviceCapabilities();

  const capability = getCapability(id);
  const isUsable = isCapabilityUsable(id);

  return {
    ...capability,
    isUsable,
    request: () => requestPermission(id),
    toggle: () => toggleCapability(id),
  };
}
