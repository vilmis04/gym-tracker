import type { InstallMethod, InstallMethodOptions } from "./install-hint.types";

/**
 * How to add the app to this device's home screen, `null` when there is
 * nothing to suggest: it runs from there already, the browser can't, or it
 * is a computer. The hint is shown once, so it waits for the user's phone.
 */
export function findInstallMethod({
  hasInstallPrompt,
}: InstallMethodOptions): InstallMethod | null {
  if (isRunningInstalled() || !window.matchMedia(TOUCH_QUERY).matches) {
    return null;
  }
  if (hasInstallPrompt) return "install_prompt";
  return isIos() ? "share_menu" : null;
}

const TOUCH_QUERY = "(hover: none) and (pointer: coarse)";

const isRunningInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches;

const isIos = () =>
  IOS_REGEX.test(navigator.userAgent) ||
  // An iPad says it is a Mac, and no Mac has a touch screen.
  (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);

// "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) …"
const IOS_REGEX = /\b(?:iPhone|iPad|iPod)\b/;
