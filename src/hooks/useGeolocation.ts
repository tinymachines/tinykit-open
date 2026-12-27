/**
 * Geolocation hook for tracking user position
 *
 * Provides current position with error handling for iOS Safari.
 * Integrates with Device Capabilities for permission management.
 */

import { useState, useEffect, useCallback } from "react";
import { useDeviceCapability } from "./useDeviceCapability";

interface GeolocationState {
  position: GeolocationPosition | null;
  error: GeolocationPositionError | null;
  isLoading: boolean;
}

interface UseGeolocationOptions {
  enableHighAccuracy?: boolean;
  timeout?: number;
  maximumAge?: number;
  watch?: boolean;
}

const defaultOptions: UseGeolocationOptions = {
  enableHighAccuracy: true,
  timeout: 10000,
  maximumAge: 0,
  watch: false,
};

export function useGeolocation(options: UseGeolocationOptions = {}) {
  const { enableHighAccuracy, timeout, maximumAge, watch } = {
    ...defaultOptions,
    ...options,
  };

  const locationCapability = useDeviceCapability("location");

  const [state, setState] = useState<GeolocationState>({
    position: null,
    error: null,
    isLoading: false,
  });

  const handleSuccess = useCallback((position: GeolocationPosition) => {
    setState((prev) => ({
      ...prev,
      position,
      error: null,
      isLoading: false,
    }));
  }, []);

  const handleError = useCallback((error: GeolocationPositionError) => {
    setState((prev) => ({
      ...prev,
      error,
      isLoading: false,
    }));
  }, []);

  const getCurrentPosition = useCallback(async () => {
    if (!locationCapability.isUsable) {
      if (locationCapability.effectiveStatus === "prompt") {
        const granted = await locationCapability.request();
        if (!granted) return;
      } else {
        return;
      }
    }

    setState((prev) => ({ ...prev, isLoading: true }));
    navigator.geolocation.getCurrentPosition(handleSuccess, handleError, {
      enableHighAccuracy,
      timeout,
      maximumAge,
    });
  }, [
    locationCapability,
    handleSuccess,
    handleError,
    enableHighAccuracy,
    timeout,
    maximumAge,
  ]);

  useEffect(() => {
    if (!locationCapability.isUsable || !watch) return;

    const setLoading = () =>
      setState((prev) => ({ ...prev, isLoading: true }));
    queueMicrotask(setLoading);

    const watchId = navigator.geolocation.watchPosition(
      handleSuccess,
      handleError,
      { enableHighAccuracy, timeout, maximumAge }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [
    locationCapability.isUsable,
    watch,
    handleSuccess,
    handleError,
    enableHighAccuracy,
    timeout,
    maximumAge,
  ]);

  return {
    ...state,
    getCurrentPosition,
    latitude: state.position?.coords.latitude ?? null,
    longitude: state.position?.coords.longitude ?? null,
    accuracy: state.position?.coords.accuracy ?? null,
    isSupported: locationCapability.isSupported,
    isEnabled: locationCapability.userEnabled,
    isUsable: locationCapability.isUsable,
    permissionStatus: locationCapability.permissionStatus,
    capabilityStatus: locationCapability.effectiveStatus,
    requestPermission: locationCapability.request,
    toggleCapability: locationCapability.toggle,
  };
}
