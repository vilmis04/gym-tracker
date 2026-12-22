import { useState } from "react";

import { useLazyModule } from "./use-lazy-module";

import type { LazyModule, LazyModuleOptions } from "./lazy.types";

/**
 * The module of something a button opens, from the first time it is opened
 * (or from the start when loaded by then). Rendering what it holds replaces
 * the button, so that waits for the opening, when focus moves on anyway,
 * instead of taking focus from a button the user is on.
 */
export function useModuleOnceOpened<Module>(
  lazyModule: LazyModule<Module>,
  options: LazyModuleOptions,
): Module | undefined {
  const loaded = useLazyModule(lazyModule, options);
  const [isInUse, setIsInUse] = useState(loaded !== undefined);

  if (!isInUse && options.isNeeded && loaded !== undefined) setIsInUse(true);

  return isInUse ? loaded : undefined;
}
