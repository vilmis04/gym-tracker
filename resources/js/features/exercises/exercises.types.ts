import type { Locale } from "@/lib/i18n/i18n.types";

import type {
  exerciseMatchSchema,
  exerciseSuggestionsSchema,
  exerciseSummarySchema,
} from "./schemas";
import type { z } from "zod";

/**
 * An exercise with its names in the reader's language (`displayName`, else
 * the `name` it was created with), its machine and tags.
 */
export type ExerciseSummary = z.infer<typeof exerciseSummarySchema>;

/**
 * A search result. `isExactMatch`: a name equals the query ignoring case,
 * accents and spacing (the picker then offers no "Create").
 */
export type ExerciseMatch = z.infer<typeof exerciseMatchSchema>;

/** The exercises the picker shows before typing, and where they come from. */
export type ExerciseSuggestions = z.infer<typeof exerciseSuggestionsSchema>;

export interface ExerciseListOptions {
  locale: Locale;
  /** Defaults to 20 for search and 8 for suggestions; at most 50. */
  limit?: number;
  signal?: AbortSignal;
}

export interface ExerciseListQuery {
  query?: string;
  locale: Locale;
  limit?: number;
}
