export interface LazyModule<Module> {
  /** The module once it has loaded, `undefined` before. */
  get: () => Module | undefined;
  /** Loads it once; a failed load is tried again by the next call. */
  load: () => Promise<Module>;
  /** Calls back once it has loaded; returns how to stop. */
  subscribe: (onLoaded: () => void) => () => void;
}

export interface LazyModuleOptions {
  /** Loads the module at once instead of when the browser is idle. */
  isNeeded: boolean;
  /** The module was needed and didn't load (offline, or a new version is out). */
  onFailure?: () => void;
}
