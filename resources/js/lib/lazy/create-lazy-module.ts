import type { LazyModule } from "./lazy.types";

/**
 * A part of the app that isn't needed to show a page (a menu, a dialog, an
 * SDK), in a chunk of its own: `createLazyModule(() => import("./menu"))`.
 * Unlike `React.lazy` it answers at once when loaded already, so what a tap
 * opens can open (and take focus) within that tap, and a load that failed
 * without a connection can be tried again.
 */
export function createLazyModule<Module>(
  importModule: () => Promise<Module>,
): LazyModule<Module> {
  let loaded: Module | undefined;
  let loading: Promise<Module> | null = null;
  const listeners = new Set<() => void>();

  const importOnce = async () => {
    try {
      loaded = await importModule();
      for (const listener of listeners) listener();
      return loaded;
    } catch (error) {
      loading = null;
      throw error;
    }
  };

  return {
    get: () => loaded,
    load: () => (loading ??= importOnce()),
    subscribe: (onLoaded) => {
      listeners.add(onLoaded);
      return () => listeners.delete(onLoaded);
    },
  };
}
