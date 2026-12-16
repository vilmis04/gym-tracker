import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale } from "use-intl";

import type { CatalogListOptions } from "../exercises.types";
import type { CatalogSuggestionsState } from "./catalog-picker.types";

/**
 * A picker's suggestions (what it lists before typing), from
 * `fetchSuggestions` (a stable module function): loaded when the picker
 * mounts, so they are there when it opens, and loaded again by `refresh()`
 * (each opening), keeping the last list on screen meanwhile. A failure keeps
 * the last list (none at first): typing still searches.
 */
export function useCatalogSuggestions<T>(
  fetchSuggestions: (options: CatalogListOptions) => Promise<T>,
): CatalogSuggestionsState<T> {
  const locale = useLocale();
  const [suggestions, setSuggestions] = useState<T | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const refresh = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    fetchSuggestions({ locale, signal: controller.signal }).then(
      (nextSuggestions) => {
        if (!controller.signal.aborted) setSuggestions(nextSuggestions);
      },
      // Suggestions are a shortcut: without them the list starts empty and
      // typing still searches, so a failure isn't worth an error message.
      () => {},
    );
  }, [fetchSuggestions, locale]);

  useEffect(() => {
    refresh();
    return () => controllerRef.current?.abort();
  }, [refresh]);

  return { suggestions, refresh };
}
