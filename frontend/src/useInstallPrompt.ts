import { useSyncExternalStore } from "react";

/** Chrome's install event (not in lib.dom). Safari has no equivalent. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const set = (event: BeforeInstallPromptEvent | null) => {
  deferred = event;
  listeners.forEach((l) => l());
};

// Listened for at import time: the event fires once, possibly before any component mounts.
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault(); // keep it for our own button instead of the browser's banner
  set(e as BeforeInstallPromptEvent);
});
window.addEventListener("appinstalled", () => set(null));

const subscribe = (fn: () => void) => (listeners.add(fn), () => void listeners.delete(fn));

const ua = navigator.userAgent;
// iPadOS calls itself a Mac, but Macs don't have touch screens.
const isIos = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
const isAndroid = /Android/.test(ua);
const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

/**
 * How this device can add the app to its home screen: "prompt" (Android, one tap),
 * "instructions" (iOS, by hand), or null (desktop, already installed, or not offered).
 */
export function useInstallPrompt() {
  const event = useSyncExternalStore(subscribe, () => deferred);
  const mode = isInstalled() ? null : isIos ? "instructions" : isAndroid && event ? "prompt" : null;

  const prompt = async () => {
    if (!event) return;
    set(null); // each event can only be used once
    await event.prompt();
  };

  return { mode, prompt } as const;
}
