/**
 * Device identification and platform detection
 *
 * Generates a stable UUID on first launch, persists to localStorage.
 */

import { app, key } from "../app";

const STORAGE_KEY = () => key("device-info");

export interface DeviceInfo {
  deviceId: string;
  createdAt: string;
  platform: string;
  appVersion: string;
}

function detectPlatform(): string {
  if (typeof navigator === "undefined") return "unknown";

  const ua = navigator.userAgent;

  if (/iPad|iPhone|iPod/.test(ua)) return "ios";
  if (/Android/.test(ua)) return "android";
  if (/Mac/.test(ua)) return "macos";
  if (/Win/.test(ua)) return "windows";
  if (/Linux/.test(ua)) return "linux";

  return "unknown";
}

function getOrCreateDeviceInfo(): DeviceInfo {
  if (typeof localStorage === "undefined") {
    return {
      deviceId: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      platform: "unknown",
      appVersion: app().build.version,
    };
  }

  const stored = localStorage.getItem(STORAGE_KEY());
  if (stored) {
    try {
      const parsed = JSON.parse(stored) as DeviceInfo;
      if (parsed.deviceId && parsed.createdAt && parsed.platform) {
        return parsed;
      }
    } catch {
      // Invalid JSON, create new
    }
  }

  const info: DeviceInfo = {
    deviceId: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    platform: detectPlatform(),
    appVersion: app().build.version,
  };

  localStorage.setItem(STORAGE_KEY(), JSON.stringify(info));
  return info;
}

let cachedDeviceInfo: DeviceInfo | null = null;

export function getOrCreateDeviceId(): string {
  if (!cachedDeviceInfo) {
    cachedDeviceInfo = getOrCreateDeviceInfo();
  }
  return cachedDeviceInfo.deviceId;
}

export function getDeviceInfo(): DeviceInfo {
  if (!cachedDeviceInfo) {
    cachedDeviceInfo = getOrCreateDeviceInfo();
  }
  return cachedDeviceInfo;
}

export function clearDeviceInfo(): void {
  cachedDeviceInfo = null;
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem(STORAGE_KEY());
  }
}

export type Phone = "iphone" | "pixel" | "samsung" | "android";
/** which kind of phone this is, for steps that differ by phone (where the camera's night mode is): an iPhone from the
 *  user agent; an Android's model asked of userAgentData where the browser offers it (Chrome), else the user agent; null
 * for anything that is not a phone. From an app's shooting tips. */
export async function whichPhone(): Promise<Phone | null> {
  const ua = navigator.userAgent;
  if (/iPhone|iPod/.test(ua)) return "iphone";
  if (!/Android/.test(ua)) return null;
  let model = ua;
  try {
    const d = (navigator as unknown as { userAgentData?: { getHighEntropyValues?: (h: string[]) => Promise<{ model?: string }> } }).userAgentData;
    model += " " + ((await d?.getHighEntropyValues?.(["model"]))?.model ?? "");
  } catch { /* not offered */ }
  if (/Pixel/.test(model)) return "pixel";
  if (/SM-|SamsungBrowser|Galaxy/.test(model)) return "samsung";
  return "android";
}
