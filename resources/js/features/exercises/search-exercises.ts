import * as z from "zod/mini";

import { requestJson } from "@/lib/http/request-json";

import { buildCatalogListQuery, isSearchableQuery } from "./catalog-query";
import { exerciseMatchSchema, exerciseSuggestionsSchema } from "./schemas";

import type {
  CatalogListOptions,
  ExerciseMatch,
  ExerciseSuggestions,
} from "./exercises.types";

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
  { locale, limit, signal }: CatalogListOptions,
): Promise<ExerciseMatch[]> {
  if (!isSearchableQuery(query)) return [];

  const result = await requestJson({
    method: "GET",
    url: `/actions/exercises/search?${buildCatalogListQuery({ query, locale, limit })}`,
    schema: z.array(exerciseMatchSchema),
    signal,
  });
  if (!result.ok) throw new Error(`Exercise search failed: ${result.error}`);
  return result.data;
}

/**
 * What the picker shows before typing: the exercises the user logged most
 * recently (newest first, each once), or popular seeded exercises while they
 * have logged none.
 *
 * @throws {Error} When the request fails or `signal` aborts it.
 */
export async function fetchExerciseSuggestions({
  locale,
  limit,
  signal,
}: CatalogListOptions): Promise<ExerciseSuggestions> {
  const result = await requestJson({
    method: "GET",
    url: `/actions/exercises/suggestions?${buildCatalogListQuery({ locale, limit })}`,
    schema: exerciseSuggestionsSchema,
    signal,
  });
  if (!result.ok) {
    throw new Error(`Exercise suggestions failed: ${result.error}`);
  }
  return result.data;
}
