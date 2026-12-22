import * as z from "zod/mini";

import { requestJson } from "@/lib/http/request-json";
import { type Result } from "@/lib/result";

import {
  exerciseFormSchema,
  exerciseIdSchema,
  exerciseSummarySchema,
  exerciseViewSchema,
  tagOptionSchema,
} from "./schemas";

import type {
  CreateExerciseInput,
  DeleteExerciseInput,
  ExerciseSummary,
  ExerciseView,
  FetchExerciseInput,
  FetchTagOptionsInput,
  TagOption,
  UpdateExerciseInput,
} from "./exercises.types";

// The exercise form's endpoints (routes/web.go → handlers/exercises). The
// signed-in user always comes from the session, never from the input.

/**
 * Creates an exercise and returns it as lists show it, in `locale`, ready to
 * add to the session.
 *
 * - Fields breaking exerciseFormSchema → `VALIDATION` (checked before
 *   sending), as is a machine or tag the server doesn't know
 * - The machine (or no machine) already has an exercise of that name in any
 *   language, ignoring case, accents and spacing → `CONFLICT`
 */
export async function createExercise({
  values,
  locale,
}: CreateExerciseInput): Promise<Result<ExerciseSummary>> {
  const parsedValues = exerciseFormSchema.safeParse(values);
  if (!parsedValues.success) return { ok: false, error: "VALIDATION" };
  return requestJson({
    method: "POST",
    url: `/actions/exercises?${new URLSearchParams({ locale })}`,
    body: parsedValues.data,
    schema: exerciseSummarySchema,
  });
}

/**
 * Replaces an exercise the user created with `values` (tags included) and
 * returns it as lists show it. Errors as createExercise, and:
 *
 * - Someone else's or a seeded exercise → `FORBIDDEN`
 * - No such exercise → `NOT_FOUND`
 */
export async function updateExercise({
  exerciseId,
  values,
  locale,
}: UpdateExerciseInput): Promise<Result<ExerciseSummary>> {
  const parsedValues = exerciseFormSchema.safeParse(values);
  const parsedId = exerciseIdSchema.safeParse(exerciseId);
  if (!parsedValues.success || !parsedId.success) {
    return { ok: false, error: "VALIDATION" };
  }
  return requestJson({
    method: "PATCH",
    url: `/actions/exercises/${parsedId.data}?${new URLSearchParams({ locale })}`,
    body: parsedValues.data,
    schema: exerciseSummarySchema,
  });
}

/** Reads any exercise for its details or the edit form (`NOT_FOUND` if none). */
export async function fetchExercise({
  exerciseId,
  locale,
  signal,
}: FetchExerciseInput): Promise<Result<ExerciseView>> {
  const parsedId = exerciseIdSchema.safeParse(exerciseId);
  if (!parsedId.success) return { ok: false, error: "NOT_FOUND" };
  return requestJson({
    method: "GET",
    url: `/actions/exercises/${parsedId.data}?${new URLSearchParams({ locale })}`,
    schema: exerciseViewSchema,
    signal,
  });
}

/**
 * Deletes an exercise the user created.
 *
 * - Someone else's or a seeded exercise → `FORBIDDEN`
 * - A session uses it → `CONFLICT` ("Can't delete: used in sessions")
 * - No such exercise → `NOT_FOUND`
 */
export async function deleteExercise({
  exerciseId,
}: DeleteExerciseInput): Promise<Result<undefined>> {
  const parsedId = exerciseIdSchema.safeParse(exerciseId);
  if (!parsedId.success) return { ok: false, error: "NOT_FOUND" };
  return requestJson({
    method: "DELETE",
    url: `/actions/exercises/${parsedId.data}`,
    schema: z.undefined(),
  });
}

/** Every tag, labeled in `locale`, grouped by category: what "+ Tag" offers. */
export async function fetchTagOptions({
  locale,
  signal,
}: FetchTagOptionsInput): Promise<Result<TagOption[]>> {
  return requestJson({
    method: "GET",
    url: `/actions/tags?${new URLSearchParams({ locale })}`,
    schema: z.array(tagOptionSchema),
    signal,
  });
}
