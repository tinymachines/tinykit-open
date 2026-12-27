/**
 * Device Capabilities Detection Utilities
 *
 * Pure functions for detecting browser API capabilities and requesting permissions.
 * Designed for iOS Safari PWA constraints.
 */

// =============================================================================
// Feature Detection
// =============================================================================

export function detectLocation(): boolean {
  return typeof navigator !== "undefined" && "geolocation" in navigator;
}

export function detectCamera(): boolean {
  return (
    typeof navigator !== "undefined" &&
    "mediaDevices" in navigator &&
    "getUserMedia" in navigator.mediaDevices
  );
}

export function detectMicrophone(): boolean {
  return (
    typeof navigator !== "undefined" &&
    "mediaDevices" in navigator &&
    "getUserMedia" in navigator.mediaDevices
  );
}

export function detectNotifications(): boolean {
  if (typeof window === "undefined" || typeof Notification === "undefined") {
    return false;
  }

  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in window.navigator &&
      (window.navigator as unknown as { standalone: boolean }).standalone);

  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  if (isIOS && !isStandalone) {
    return false;
  }

  return true;
}

export function detectPersistentStorage(): boolean {
  return (
    typeof navigator !== "undefined" &&
    "storage" in navigator &&
    "persist" in navigator.storage
  );
}

export function detectHaptics(): boolean {
  // Always true — we use the iOS 18+ checkbox workaround when navigator.vibrate is unavailable
  return true;
}

export function detectNativeVibration(): boolean {
  return typeof navigator !== "undefined" && "vibrate" in navigator;
}

export function detectNetwork(): boolean {
  return typeof navigator !== "undefined" && "onLine" in navigator;
}

export function detectWakeLock(): boolean {
  return typeof navigator !== "undefined" && "wakeLock" in navigator;
}

export function isPWAMode(): boolean {
  if (typeof window === "undefined") return false;

  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in window.navigator &&
      (window.navigator as unknown as { standalone: boolean }).standalone)
  );
}

// =============================================================================
// Permission Checking
// =============================================================================

export async function checkPermission(
  name: PermissionName
): Promise<PermissionState | null> {
  if (typeof navigator === "undefined" || !("permissions" in navigator)) {
    return null;
  }

  try {
    const result = await navigator.permissions.query({ name });
    return result.state;
  } catch {
    return null;
  }
}

export async function checkCameraPermission(): Promise<PermissionState | null> {
  return checkPermission("camera" as PermissionName);
}

export async function checkMicrophonePermission(): Promise<PermissionState | null> {
  return checkPermission("microphone" as PermissionName);
}

export async function checkLocationPermission(): Promise<PermissionState | null> {
  return checkPermission("geolocation");
}

export function getNotificationPermission(): PermissionState | null {
  if (typeof Notification === "undefined") return null;

  const permMap: Record<NotificationPermission, PermissionState> = {
    granted: "granted",
    denied: "denied",
    default: "prompt",
  };

  return permMap[Notification.permission];
}

// =============================================================================
// Permission Requests
// =============================================================================

export async function requestLocationPermission(): Promise<boolean> {
  if (!detectLocation()) return false;

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      () => resolve(true),
      (error) => {
        resolve(error.code !== 1);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  });
}

export async function requestCameraPermission(): Promise<boolean> {
  if (!detectCamera()) return false;

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    stream.getTracks().forEach((track) => track.stop());
    return true;
  } catch {
    return false;
  }
}

export async function requestMicrophonePermission(): Promise<boolean> {
  if (!detectMicrophone()) return false;

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((track) => track.stop());
    return true;
  } catch {
    return false;
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (!detectNotifications()) return false;

  try {
    const result = await Notification.requestPermission();
    return result === "granted";
  } catch {
    return false;
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (!detectPersistentStorage()) return false;

  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function isStoragePersisted(): Promise<boolean> {
  if (!detectPersistentStorage()) return false;

  try {
    return await navigator.storage.persisted();
  } catch {
    return false;
  }
}

export async function requestWakeLock(): Promise<WakeLockSentinel | null> {
  if (!detectWakeLock()) return null;

  try {
    return await navigator.wakeLock.request("screen");
  } catch {
    return null;
  }
}

// =============================================================================
// Aggregated Detection
// =============================================================================

export interface AllCapabilitiesDetection {
  location: boolean;
  camera: boolean;
  microphone: boolean;
  notifications: boolean;
  persistentStorage: boolean;
  haptics: boolean;
  network: boolean;
  wakeLock: boolean;
}

export function detectAllCapabilities(): AllCapabilitiesDetection {
  return {
    location: detectLocation(),
    camera: detectCamera(),
    microphone: detectMicrophone(),
    notifications: detectNotifications(),
    persistentStorage: detectPersistentStorage(),
    haptics: detectHaptics(),
    network: detectNetwork(),
    wakeLock: detectWakeLock(),
  };
}
