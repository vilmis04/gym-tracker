import * as z from "zod/mini";

import { tagSlugSchema } from "@/lib/tags/schemas";
import { TagSlug } from "@/lib/tags/tag-slug";
import { TagSource } from "@/lib/tags/tag-source";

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
  machineId: z.nullable(z.uuid()),
  machineName: z.nullable(z.string()),
  tags: z.array(exerciseTagLabelSchema),
});

/** A search result (actions.ExerciseMatch in Go). */
export const exerciseMatchSchema = z.extend(exerciseSummarySchema, {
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

const MACHINE_NAME_MIN_LENGTH = 2;
const MACHINE_NAME_MAX_LENGTH = 60;

/**
 * A machine's name as the user typed it, trimmed: 2–60 characters (counted
 * like the server, by code point), the rules of nameInput in
 * handlers/machines. The server also collapses inner spaces.
 */
export const machineNameSchema = z.string().check(
  z.trim(),
  z.refine((name) => {
    const length = [...name].length;
    return (
      length >= MACHINE_NAME_MIN_LENGTH && length <= MACHINE_NAME_MAX_LENGTH
    );
  }),
);

/** A machine with its name for the locale (actions.MachineSummary in Go). */
export const machineSummarySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  displayName: z.string(),
});

/** A machine search result (actions.MachineMatch in Go). */
export const machineMatchSchema = z.extend(machineSummarySchema, {
  score: z.number(),
  isExactMatch: z.boolean(),
});

/**
 * The machine "Create" picked (actions.MachineChoice in Go): a new one, or
 * the one that already had the name (`isCreated: false`).
 */
export const machineChoiceSchema = z.object({
  machine: machineSummarySchema,
  isCreated: z.boolean(),
});

export const machineIdSchema = z.uuid();

// The exercise form's limits, as handlers/exercises in Go (exerciseInput):
// keep both in step. Lengths count code points after trimming, like Go.
const EXERCISE_NAME_MIN_LENGTH = 2;
const EXERCISE_NAME_MAX_LENGTH = 80;
const EXERCISE_DESCRIPTION_MAX_LENGTH = 500;
export const EXERCISE_TAG_COUNT_MAX = 12;

const countCodePoints = (text: string) => [...text].length;

/** An exercise's name, trimmed: 2–80 characters. */
export const exerciseNameSchema = z.string().check(
  z.trim(),
  z.refine((name) => {
    const length = countCodePoints(name);
    return (
      length >= EXERCISE_NAME_MIN_LENGTH && length <= EXERCISE_NAME_MAX_LENGTH
    );
  }),
);

/** An optional description, trimmed: at most 500 characters; blank is none. */
export const exerciseDescriptionSchema = z.pipe(
  z.string().check(
    z.trim(),
    z.refine(
      (description) =>
        countCodePoints(description) <= EXERCISE_DESCRIPTION_MAX_LENGTH,
    ),
  ),
  z.transform((description: string) =>
    description === "" ? null : description,
  ),
);

/** A tag the form saves, with whether auto-tagging suggested it. */
export const exerciseTagChoiceSchema = z.object({
  slug: z.enum(TagSlug),
  source: z.enum(TagSource),
});

/**
 * What the exercise form sends to create or edit an exercise (exerciseInput
 * in handlers/exercises): the whole exercise, so an edit without tags
 * removes them. The server also collapses inner spaces of the name and
 * checks that the machine and tags exist and the name is free.
 */
export const exerciseFormSchema = z.object({
  name: exerciseNameSchema,
  description: exerciseDescriptionSchema,
  machineId: z.nullable(machineIdSchema),
  tags: z.readonly(
    z.array(exerciseTagChoiceSchema).check(z.maxLength(EXERCISE_TAG_COUNT_MAX)),
  ),
});

export const exerciseIdSchema = z.uuid();

/** One of an exercise's tags with its label and source. */
export const exerciseViewTagSchema = z.extend(exerciseTagLabelSchema, {
  source: z.enum(TagSource),
});

/**
 * One exercise for its details and the edit form (actions.ExerciseView in
 * Go): the saved `name` and `description` and the reader's translations,
 * whether the reader created it (`isOwn`, so may edit it) and who did
 * (`creatorName`, `null` for the seeded catalog, `isSeeded`, and once the
 * creator deleted their account).
 */
export const exerciseViewSchema = z.extend(exerciseSummarySchema, {
  description: z.nullable(z.string()),
  displayDescription: z.nullable(z.string()),
  tags: z.array(exerciseViewTagSchema),
  isOwn: z.boolean(),
  creatorName: z.nullable(z.string()),
  isSeeded: z.boolean(),
});

/** A tag "+ Tag" offers (actions.TagOption in Go). */
export const tagOptionSchema = z.object({
  slug: tagSlugSchema,
  label: z.string(),
  category: z.enum(["muscle_group", "movement", "equipment"]),
});
