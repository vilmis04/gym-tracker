import { z } from "zod";

// A tag's slug: snake_case, as the tags table's check, e.g. "chest" or
// "lower_back"; not "Lower back" or "lower-back".
const TAG_SLUG_REGEX = /^[a-z][a-z0-9_]*$/;

/** One of an exercise's tags, labeled in the requested locale. */
export const exerciseTagLabelSchema = z.object({
  slug: z.string().regex(TAG_SLUG_REGEX),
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
