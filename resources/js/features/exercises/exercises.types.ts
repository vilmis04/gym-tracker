import type { Locale } from "@/lib/i18n/i18n.types";

import type {
  exerciseFormSchema,
  exerciseMatchSchema,
  exerciseSuggestionsSchema,
  exerciseSummarySchema,
  exerciseViewSchema,
  tagOptionSchema,
} from "./schemas";
import type * as z from "zod/mini";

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

export interface CatalogListOptions {
  locale: Locale;
  /** Defaults to 20 for searches and 8 for suggestions; at most 50. */
  limit?: number;
  signal?: AbortSignal;
}

export interface CatalogListQuery {
  query?: string;
  locale: Locale;
  limit?: number;
}

/**
 * One exercise for its details and the edit form: as saved (`name`,
 * `description`) and in the reader's language, with each tag's source,
 * whether the reader may edit it (`isOwn`) and who added it (`creatorName`,
 * `null` for the seeded catalog, "Gym Tracker", and for a deleted user).
 */
export type ExerciseView = z.infer<typeof exerciseViewSchema>;

/** A tag "+ Tag" offers, labeled in the reader's language. */
export type TagOption = z.infer<typeof tagOptionSchema>;

/** What the form sends; `description` may still be blank (it becomes `null`). */
export type ExerciseFormValues = z.input<typeof exerciseFormSchema>;

export interface CreateExerciseInput {
  values: ExerciseFormValues;
  /** The language of the answer's names. */
  locale: Locale;
}

export interface UpdateExerciseInput extends CreateExerciseInput {
  exerciseId: string;
}

export interface FetchExerciseInput {
  exerciseId: string;
  locale: Locale;
  signal?: AbortSignal;
}

export interface DeleteExerciseInput {
  exerciseId: string;
}

export interface FetchTagOptionsInput {
  locale: Locale;
  signal?: AbortSignal;
}

export interface FindDuplicateExerciseInput {
  name: string;
  machineId: string | null;
  /** The exercise being edited, which doesn't duplicate itself. */
  exceptId?: string;
  locale: Locale;
  signal?: AbortSignal;
}
