/**
 * Device Capabilities Context
 *
 * Combines feature detection, permission states, and user preferences
 * into a unified context for managing device capabilities.
 */

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import type {
  CapabilityId,
  CapabilityState,
  CapabilityStatus,
} from "../types/deviceCapabilities";
import { CAPABILITY_DEFINITIONS } from "../types/deviceCapabilities";
import {
  detectLocation,
  detectCamera,
  detectMicrophone,
  detectNotifications,
  detectPersistentStorage,
  detectHaptics,
  detectNetwork,
  detectWakeLock,
  checkLocationPermission,
  checkCameraPermission,
  checkMicrophonePermission,
  getNotificationPermission,
  isStoragePersisted,
  requestLocationPermission,
  requestCameraPermission,
  requestMicrophonePermission,
  requestNotificationPermission,
  requestPersistentStorage,
} from "../lib/capabilities";
import { useDeviceCapabilitiesStore } from "../stores/deviceCapabilitiesStore";

interface DeviceCapabilitiesContextValue {
  capabilities: Record<CapabilityId, CapabilityState>;
  isOnline: boolean;
  toggleCapability: (id: CapabilityId) => Promise<void>;
  requestPermission: (id: CapabilityId) => Promise<boolean>;
  refreshCapabilities: () => Promise<void>;
  getCapability: (id: CapabilityId) => CapabilityState;
  isCapabilityUsable: (id: CapabilityId) => boolean;
}

const DeviceCapabilitiesContext = createContext<
  DeviceCapabilitiesContextValue | undefined
>(undefined);

const detectionFunctions: Record<CapabilityId, () => boolean> = {
  location: detectLocation,
  camera: detectCamera,
  microphone: detectMicrophone,
  notifications: detectNotifications,
  persistentStorage: detectPersistentStorage,
  haptics: detectHaptics,
  network: detectNetwork,
  wakeLock: detectWakeLock,
};

const permissionRequestFunctions: Partial<
  Record<CapabilityId, () => Promise<boolean>>
> = {
  location: requestLocationPermission,
  camera: requestCameraPermission,
  microphone: requestMicrophonePermission,
  notifications: requestNotificationPermission,
  persistentStorage: requestPersistentStorage,
};

function calculateEffectiveStatus(
  isSupported: boolean,
  permissionStatus: PermissionState | null,
  userEnabled: boolean,
  requiresPermission: boolean
): CapabilityStatus {
  if (!isSupported) return "unavailable";
  if (!userEnabled) return "disabled";

  if (requiresPermission) {
    if (permissionStatus === "denied") return "denied";
    if (permissionStatus === "prompt") return "prompt";
    if (permissionStatus === "granted") return "granted";
    return "available";
  }

  return "available";
}

async function checkCapabilityPermission(
  id: CapabilityId
): Promise<PermissionState | null> {
  switch (id) {
    case "location":
      return checkLocationPermission();
    case "camera":
      return checkCameraPermission();
    case "microphone":
      return checkMicrophonePermission();
    case "notifications":
      return getNotificationPermission();
    case "persistentStorage": {
      const persisted = await isStoragePersisted();
      return persisted ? "granted" : "prompt";
    }
    default:
      return null;
  }
}

export function DeviceCapabilitiesProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { userPreferences, setCapabilityEnabled } =
    useDeviceCapabilitiesStore();

  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  const [capabilities, setCapabilities] = useState<
    Record<CapabilityId, CapabilityState>
  >(() => {
    const initial = {} as Record<CapabilityId, CapabilityState>;

    for (const def of CAPABILITY_DEFINITIONS) {
      const isSupported = detectionFunctions[def.id]();
      const userEnabled = userPreferences[def.id] ?? true;

      initial[def.id] = {
        id: def.id,
        label: def.label,
        description: def.description,
        icon: def.icon,
        isSupported,
        permissionStatus: null,
        userEnabled,
        effectiveStatus: calculateEffectiveStatus(
          isSupported,
          null,
          userEnabled,
          def.requiresPermission
        ),
      };
    }

    return initial;
  });

  const refreshCapabilities = useCallback(async () => {
    const updated = {} as Record<CapabilityId, CapabilityState>;

    for (const def of CAPABILITY_DEFINITIONS) {
      const isSupported = detectionFunctions[def.id]();
      const userEnabled = userPreferences[def.id] ?? true;
      const permissionStatus = def.requiresPermission
        ? await checkCapabilityPermission(def.id)
        : null;

      updated[def.id] = {
        id: def.id,
        label: def.label,
        description: def.description,
        icon: def.icon,
        isSupported,
        permissionStatus,
        userEnabled,
        effectiveStatus: calculateEffectiveStatus(
          isSupported,
          permissionStatus,
          userEnabled,
          def.requiresPermission
        ),
      };
    }

    setCapabilities(updated);
  }, [userPreferences]);

  const toggleCapability = useCallback(
    async (id: CapabilityId) => {
      const current = capabilities[id];
      const newEnabled = !current.userEnabled;

      if (newEnabled && current.permissionStatus === "prompt") {
        const requestFn = permissionRequestFunctions[id];
        if (requestFn) {
          const granted = await requestFn();
          if (!granted) {
            await refreshCapabilities();
            return;
          }
        }
      }

      setCapabilityEnabled(id, newEnabled);
      setTimeout(() => refreshCapabilities(), 0);
    },
    [capabilities, setCapabilityEnabled, refreshCapabilities]
  );

  const requestPermission = useCallback(
    async (id: CapabilityId): Promise<boolean> => {
      const requestFn = permissionRequestFunctions[id];
      if (!requestFn) return false;

      const granted = await requestFn();
      await refreshCapabilities();
      return granted;
    },
    [refreshCapabilities]
  );

  const getCapability = useCallback(
    (id: CapabilityId): CapabilityState => {
      return capabilities[id];
    },
    [capabilities]
  );

  const isCapabilityUsable = useCallback(
    (id: CapabilityId): boolean => {
      const cap = capabilities[id];
      return (
        cap.isSupported &&
        cap.userEnabled &&
        (cap.effectiveStatus === "available" ||
          cap.effectiveStatus === "granted")
      );
    },
    [capabilities]
  );

  useEffect(() => {
    refreshCapabilities();
  }, [refreshCapabilities]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        refreshCapabilities();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [refreshCapabilities]);

  // refreshCapabilities changes whenever the preferences do, so this re-reads on each change
  useEffect(() => {
    refreshCapabilities();
  }, [refreshCapabilities]);

  return (
    <DeviceCapabilitiesContext.Provider
      value={{
        capabilities,
        isOnline,
        toggleCapability,
        requestPermission,
        refreshCapabilities,
        getCapability,
        isCapabilityUsable,
      }}
    >
      {children}
    </DeviceCapabilitiesContext.Provider>
  );
}

// the provider's own hook lives beside it; fast refresh reloads the file whole
// eslint-disable-next-line react-refresh/only-export-components
export function useDeviceCapabilities() {
  const context = useContext(DeviceCapabilitiesContext);
  if (!context) {
    throw new Error(
      "useDeviceCapabilities must be used within DeviceCapabilitiesProvider"
    );
  }
  return context;
}
