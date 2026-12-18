import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale } from "use-intl";

import { fetchExerciseSuggestions } from "../search-exercises";

import type { ExerciseSuggestionsState } from "./exercise-picker.types";

/**
 * The picker's suggestions (recent, else popular exercises): loaded when the
 * picker mounts, so they are there when it opens, and loaded again by
 * `refresh()` (each opening), keeping the last list on screen meanwhile.
 * A failure keeps the last list (none at first): typing still searches.
 */
export function useExerciseSuggestions(): ExerciseSuggestionsState {
  const locale = useLocale();
  const [suggestions, setSuggestions] =
    useState<ExerciseSuggestionsState["suggestions"]>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const refresh = useCallback(() => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    fetchExerciseSuggestions({ locale, signal: controller.signal }).then(
      (nextSuggestions) => {
        if (!controller.signal.aborted) setSuggestions(nextSuggestions);
      },
      // Suggestions are a shortcut: without them the list starts empty and
      // typing still searches, so a failure isn't worth an error message.
      () => {},
    );
  }, [locale]);

  useEffect(() => {
    refresh();
    return () => controllerRef.current?.abort();
  }, [refresh]);

  return { suggestions, refresh };
}
