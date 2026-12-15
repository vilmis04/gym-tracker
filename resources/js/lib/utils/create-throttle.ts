import type { Throttle } from "./create-throttle.types";

/**
 * Limits `callback` to one run per `intervalMs`, without losing the last
 * request: the first request runs at once, and any requests during the
 * interval become a single run at its end. For bursts of the same work,
 * e.g. refreshing the page for several realtime changes and the window's
 * `focus` and `visibilitychange` at once (E05-T06).
 */
export function createThrottle(
  callback: () => void,
  intervalMs: number,
): Throttle {
  let lastRunAt = Number.NEGATIVE_INFINITY;
  let pendingTimeoutId: ReturnType<typeof setTimeout> | undefined;

  const run = () => {
    pendingTimeoutId = undefined;
    lastRunAt = Date.now();
    callback();
  };

  return {
    request: () => {
      if (pendingTimeoutId !== undefined) return;
      const waitMs = lastRunAt + intervalMs - Date.now();
      if (waitMs <= 0) {
        run();
        return;
      }
      pendingTimeoutId = setTimeout(run, waitMs);
    },
    cancel: () => {
      clearTimeout(pendingTimeoutId);
      pendingTimeoutId = undefined;
    },
  };
}
