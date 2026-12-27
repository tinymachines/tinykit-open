/**
 * usePWAInstall Hook
 *
 * Captures the `beforeinstallprompt` event and provides methods
 * to check installation status and trigger the install prompt.
 *
 * For iOS, which doesn't support the Web App Install API,
 * provides detection and fallback guidance.
 */

import { useState, useEffect, useCallback, useSyncExternalStore } from "react";
import { installOffers, type InstallOffer } from "../lib/install";

type BeforeInstallPromptEvent = InstallOffer;

declare global {
  interface WindowEventMap {
    beforeinstallprompt: BeforeInstallPromptEvent;
  }
}

export interface UsePWAInstallResult {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isIOSSafari: boolean;
  triggerInstall: () => Promise<boolean>;
}

function isStandaloneMode(): boolean {
  if (window.matchMedia("(display-mode: standalone)").matches) {
    return true;
  }

  if ("standalone" in window.navigator) {
    return (window.navigator as { standalone?: boolean }).standalone === true;
  }

  return false;
}

function detectIOS(): boolean {
  const userAgent = window.navigator.userAgent.toLowerCase();
  return /iphone|ipad|ipod/.test(userAgent);
}

function detectIOSSafari(): boolean {
  const userAgent = window.navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(userAgent);
  const isSafari =
    /safari/.test(userAgent) && !/crios|fxios|opios|mercury/.test(userAgent);
  return isIOS && isSafari;
}

export function usePWAInstall(): UsePWAInstallResult {
  // the offer as lib/install keeps it: Chrome sends it once, often before this hook has mounted (a boot-first app is
  // mounted at its hand-off; a page reached later in the visit mounts later still)
  const keeper = installOffers();
  const deferredPrompt: BeforeInstallPromptEvent | null = useSyncExternalStore(keeper.on, keeper.offer, () => null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS] = useState(detectIOS);
  const [isIOSSafari] = useState(detectIOSSafari);

  useEffect(() => {
    const standaloneMode = isStandaloneMode();
    Promise.resolve().then(() => {
      setIsInstalled(standaloneMode);
    });

    const handleAppInstalled = () => {
      setIsInstalled(true);
      installOffers().drop();
    };

    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  useEffect(() => {
    // an offer that comes while the panel is up: the browser's own banner is held back, as ever (the keeper keeps it)
    const handleBeforeInstallPrompt = (e: BeforeInstallPromptEvent) => {
      e.preventDefault();
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
    };
  }, []);

  const triggerInstall = useCallback(async (): Promise<boolean> => {
    if (!deferredPrompt) return false;

    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    installOffers().drop();   // an offer is good for one prompt

    return outcome === "accepted";
  }, [deferredPrompt]);

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    isIOSSafari,
    triggerInstall,
  };
}
