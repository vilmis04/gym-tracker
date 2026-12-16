export interface CatalogSuggestionsState<T> {
  /** `null` until the first answer arrives. */
  suggestions: T | null;
  /** Loads them again, keeping the current ones meanwhile. */
  refresh: () => void;
}
