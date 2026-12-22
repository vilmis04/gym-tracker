/** A chunk in Vite's `manifest.json`, as far as the bundle check reads it. */
export interface ManifestChunk {
  file: string;
  imports?: string[] | undefined;
}

export type Manifest = Record<string, ManifestChunk>;

export interface FirstLoadBudget {
  /** The page component, e.g. "Session". */
  page: string;
  /** The most its first load may take, in gzipped bytes. */
  maximumBytes: number;
}

export interface FirstLoadOptions {
  manifest: Manifest;
  page: string;
  locales: readonly string[];
  /** A built file's size as browsers download it. */
  getGzipSize: (file: string) => number;
}

export interface FirstLoad {
  page: string;
  /** The language whose messages are the larger. */
  locale: string;
  bytes: number;
  files: string[];
}
