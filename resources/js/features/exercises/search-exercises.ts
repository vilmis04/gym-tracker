import { z } from "zod";

import { requestJson } from "@/lib/http/request-json";

import { exerciseMatchSchema, exerciseSummarySchema } from "./schemas";

import type {
  ExerciseListOptions,
  ExerciseListQuery,
  ExerciseMatch,
  ExerciseSummary,
} from "./exercises.types";

/**
 * Mirrors the server (exerciseSearchMinQueryLength in actions): shorter
 * queries find nothing, so they aren't sent; show recent exercises instead.
 */
export const EXERCISE_SEARCH_MIN_QUERY_LENGTH = 2;

/**
 * Ranks catalog exercises for `query` by any of their names, in EN or LT,
 * ignoring case, accents and small typos: exact name, name prefix, word
 * prefix, trigram similarity, then description. Equal scores put the
 * exercises the user used most recently first, then alphabetical.
 *
 * @throws {Error} When the search fails or `signal` aborts it.
 */
export async function searchExercises(
  query: string,
  { locale, limit, signal }: ExerciseListOptions,
): Promise<ExerciseMatch[]> {
  if (query.trim().length < EXERCISE_SEARCH_MIN_QUERY_LENGTH) return [];

  const result = await requestJson({
    method: "GET",
    url: `/actions/exercises/search?${buildQuery({ query, locale, limit })}`,
    schema: z.array(exerciseMatchSchema),
    signal,
  });
  if (!result.ok) throw new Error(`Exercise search failed: ${result.error}`);
  return result.data;
}

/**
 * The exercises the user logged most recently, newest first, each once.
 *
 * @throws {Error} When the request fails or `signal` aborts it.
 */
export async function fetchRecentExercises({
  locale,
  limit,
  signal,
}: ExerciseListOptions): Promise<ExerciseSummary[]> {
  const result = await requestJson({
    method: "GET",
    url: `/actions/exercises/recent?${buildQuery({ locale, limit })}`,
    schema: z.array(exerciseSummarySchema),
    signal,
  });
  if (!result.ok) {
    throw new Error(`Recent exercises failed: ${result.error}`);
  }
  return result.data;
}

const buildQuery = ({
  query,
  locale,
  limit,
}: ExerciseListQuery): URLSearchParams => {
  const params = new URLSearchParams();
  if (query !== undefined) params.set("q", query);
  params.set("locale", locale);
  if (limit !== undefined) params.set("limit", String(limit));
  return params;
};
