/**
 * Runs `task` once the page has loaded and the browser has nothing more
 * urgent to do. Returns how to cancel it.
 */
export function runWhenIdle(task: () => void): () => void {
  let cancelScheduled = () => {};

  const schedule = () => {
    // Safari has no requestIdleCallback.
    if (typeof window.requestIdleCallback !== "function") {
      const timer = window.setTimeout(task, IDLE_FALLBACK_MS);
      cancelScheduled = () => window.clearTimeout(timer);
      return;
    }
    const handle = window.requestIdleCallback(task, {
      timeout: IDLE_TIMEOUT_MS,
    });
    cancelScheduled = () => window.cancelIdleCallback(handle);
  };

  if (document.readyState === "complete") {
    schedule();
  } else {
    window.addEventListener("load", schedule, { once: true });
  }

  return () => {
    window.removeEventListener("load", schedule);
    cancelScheduled();
  };
}

const IDLE_FALLBACK_MS = 200;
// A page that never rests still gets its menus before long.
const IDLE_TIMEOUT_MS = 2000;
