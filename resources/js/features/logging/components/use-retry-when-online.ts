import { useEffect, useEffectEvent } from "react";

/**
 * Runs `retryFailed` once the browser is back online ("changes will sync"),
 * and again after 1, 3 and 10 seconds: browsers say they are
 * online as soon as the network is up, often before requests get through,
 * so the first try can fail too. `retryFailed` must do nothing when nothing
 * failed.
 */
export function useRetryWhenOnline(retryFailed: () => void) {
  const retry = useEffectEvent(retryFailed);

  useEffect(() => {
    let timeoutIds: number[] = [];
    const cancelRetries = () => {
      timeoutIds.forEach((timeoutId) => window.clearTimeout(timeoutId));
      timeoutIds = [];
    };
    const handleOnline = () => {
      cancelRetries();
      retry();
      timeoutIds = RETRY_DELAYS_MS.map((delay) =>
        window.setTimeout(() => retry(), delay),
      );
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", cancelRetries);
    return () => {
      cancelRetries();
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", cancelRetries);
    };
  }, []);
}

const RETRY_DELAYS_MS = [1_000, 3_000, 10_000];
