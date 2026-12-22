import { useEffect, useEffectEvent, useSyncExternalStore } from "react";

import { runWhenIdle } from "./run-when-idle";

import type { LazyModule, LazyModuleOptions } from "./lazy.types";

/**
 * The module, once loaded: when the browser is idle, so it is there before
 * it is wanted and works without a connection from then on, or at once
 * while `isNeeded`.
 */
export function useLazyModule<Module>(
  lazyModule: LazyModule<Module>,
  { isNeeded, onFailure }: LazyModuleOptions,
): Module | undefined {
  const loaded = useSyncExternalStore(lazyModule.subscribe, lazyModule.get);
  const isLoaded = loaded !== undefined;
  const reportFailure = useEffectEvent(() => onFailure?.());

  useEffect(() => {
    if (isLoaded) return;
    if (!isNeeded) {
      // Nobody waits for it yet: needing it tries again.
      return runWhenIdle(() => void lazyModule.load().catch(() => {}));
    }

    let isCancelled = false;
    lazyModule.load().catch(() => {
      if (!isCancelled) reportFailure();
    });
    return () => {
      isCancelled = true;
    };
  }, [lazyModule, isLoaded, isNeeded]);

  return loaded;
}
