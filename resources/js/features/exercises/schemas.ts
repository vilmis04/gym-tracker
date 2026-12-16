import { z } from "zod";

import { tagSlugSchema } from "@/lib/tags/schemas";

/** One of an exercise's tags, labeled in the requested locale. */
export const exerciseTagLabelSchema = z.object({
  slug: tagSlugSchema,
  label: z.string(),
});

/** An exercise as lists show it (actions.ExerciseSummary in Go). */
export const exerciseSummarySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  displayName: z.string(),
  machineId: z.uuid().nullable(),
  machineName: z.string().nullable(),
  tags: z.array(exerciseTagLabelSchema),
});

/** A search result (actions.ExerciseMatch in Go). */
export const exerciseMatchSchema = exerciseSummarySchema.extend({
  score: z.number(),
  isExactMatch: z.boolean(),
});

/**
 * What the picker shows before typing (actions.ExerciseSuggestions in Go):
 * the user's recent exercises, or popular seeded ones while they have none.
 */
export const exerciseSuggestionsSchema = z.object({
  source: z.enum(["recent", "popular"]),
  exercises: z.array(exerciseSummarySchema),
});
