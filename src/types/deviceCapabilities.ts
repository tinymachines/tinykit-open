/**
 * Device Capabilities Type Definitions
 *
 * TypeScript interfaces for managing browser API capabilities
 * with user-controllable toggles for iOS Safari PWA.
 */

export type CapabilityId =
  | "location"
  | "camera"
  | "microphone"
  | "notifications"
  | "persistentStorage"
  | "haptics"
  | "network"
  | "wakeLock";

export type CapabilityStatus =
  | "available" // API exists, ready to use
  | "unavailable" // API not supported
  | "denied" // User denied permission
  | "prompt" // Permission not yet requested
  | "granted" // Permission granted
  | "disabled"; // User toggled off in app

export interface CapabilityState {
  id: CapabilityId;
  label: string;
  description: string;
  icon: string;
  isSupported: boolean;
  permissionStatus: PermissionState | null;
  userEnabled: boolean;
  effectiveStatus: CapabilityStatus;
}

export interface CapabilityDefinition {
  id: CapabilityId;
  label: string;
  description: string;
  icon: string;
  category: "location" | "media" | "storage" | "system";
  requiresPermission: boolean;
  permissionName?: PermissionName;
}

export const CAPABILITY_DEFINITIONS: CapabilityDefinition[] = [
  {
    id: "location",
    label: "Location",
    description: "Access GPS for location-based features",
    icon: "MapPin",
    category: "location",
    requiresPermission: true,
    permissionName: "geolocation",
  },
  {
    id: "camera",
    label: "Camera",
    description: "Take photos and scan documents",
    icon: "Camera",
    category: "media",
    requiresPermission: true,
  },
  {
    id: "microphone",
    label: "Microphone",
    description: "Record audio notes",
    icon: "Mic",
    category: "media",
    requiresPermission: true,
  },
  {
    id: "notifications",
    label: "Notifications",
    description: "Receive push notifications",
    icon: "Bell",
    category: "system",
    requiresPermission: true,
  },
  {
    id: "persistentStorage",
    label: "Persistent Storage",
    description: "Prevent data from being cleared by the browser",
    icon: "HardDrive",
    category: "storage",
    requiresPermission: false,
  },
  {
    id: "haptics",
    label: "Haptics",
    description: "Vibration feedback for interactions",
    icon: "Vibrate",
    category: "system",
    requiresPermission: false,
  },
  {
    id: "network",
    label: "Network",
    description: "Online/offline connectivity status",
    icon: "Wifi",
    category: "system",
    requiresPermission: false,
  },
  {
    id: "wakeLock",
    label: "Screen Wake Lock",
    description: "Keep screen on during active use",
    icon: "Sun",
    category: "system",
    requiresPermission: false,
  },
];
