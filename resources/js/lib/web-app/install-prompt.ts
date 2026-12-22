import { useSyncExternalStore } from "react";

import type { BeforeInstallPromptEvent } from "./web-app.types";

/**
 * Keeps the browser's offer to install the app for the hint on Home
 * (E10-T06). It comes once, soon after the page has loaded, so app.tsx
 * listens from the start. Only Chromium makes it, and only while the app
 * isn't installed.
 */
export function watchForInstallPrompt() {
  window.addEventListener("beforeinstallprompt", (event) => {
    // Chrome would show a banner of its own, on every page and more than once.
    event.preventDefault();
    setInstallPrompt(event);
  });
  window.addEventListener("appinstalled", forgetInstallPrompt);
}

/** `null` until the browser offers to install the app. */
export function useInstallPrompt(): BeforeInstallPromptEvent | null {
  return useSyncExternalStore(subscribe, getInstallPrompt);
}

/** After it has been used: it opens the dialog only once. */
export function forgetInstallPrompt() {
  setInstallPrompt(null);
}

let installPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

const getInstallPrompt = () => installPrompt;

const setInstallPrompt = (event: BeforeInstallPromptEvent | null) => {
  installPrompt = event;
  for (const listener of listeners) listener();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
