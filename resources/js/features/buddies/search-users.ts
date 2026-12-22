import * as z from "zod/mini";

import { requestJson } from "@/lib/http/request-json";

import { userSearchResultSchema } from "./schemas";

import type { UserSearchResult } from "./buddies.types";

/**
 * Mirrors the server (actions.SearchMinQueryLength): a name prefix needs at
 * least 3 characters, and no email is shorter, so shorter queries aren't
 * sent at all.
 */
export const SEARCH_MIN_QUERY_LENGTH = 3;

/**
 * Finds people to add as buddies: an exact email, or a prefix of the name or
 * of any word in it; never the caller, never emails, at most 20 rows, each
 * with the caller's relation to that user.
 *
 * @throws {Error} When the search fails or `signal` aborts it.
 */
export async function searchUsers(
  query: string,
  { signal }: { signal?: AbortSignal } = {},
): Promise<UserSearchResult[]> {
  const result = await requestJson({
    method: "GET",
    url: `/actions/buddies/search?${new URLSearchParams({ q: query })}`,
    schema: z.array(userSearchResultSchema),
    signal,
  });
  if (!result.ok) throw new Error(`User search failed: ${result.error}`);
  return result.data;
}
