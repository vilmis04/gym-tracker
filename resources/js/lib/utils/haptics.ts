/**
 * A short vibration confirming a tap that saved something (adding a set),
 * on phones that support it (Android; iOS Safari has no Vibration API).
 */
export function triggerHapticFeedback() {
  if (typeof navigator.vibrate === "function") navigator.vibrate(HAPTIC_MS);
}

const HAPTIC_MS = 10;
