import { z } from "zod";

import type { TypedSupabaseClient } from "@/lib/supabase/types";

import { userSearchRowSchema } from "./schemas";

import type { UserSearchResult } from "./buddies.types";

/**
 * Mirrors `search_users`: a name prefix needs at least 3 characters, and no
 * email is shorter, so shorter queries aren't sent at all.
 */
export const SEARCH_MIN_QUERY_LENGTH = 3;

/**
 * Finds people to add as buddies (E05-T02) with the `search_users` RPC
 * (E05-T01): an exact email, or a prefix of the name or of any word in it;
 * never the caller, never emails, at most 20 rows, each with the caller's
 * relation to that user. Runs as whoever `client` acts for (the browser
 * client with the Clerk token), so the RPC's `uid()` is the signed-in user.
 *
 * Called from the browser rather than a Server Action: Server Actions are
 * dispatched one at a time, while a search box needs to abort a stale
 * request as soon as the query changes.
 *
 * @throws The Supabase error (e.g. `42501` when signed out), an `AbortError`
 *   when `signal` aborts, or a `ZodError` for an unexpected row shape.
 */
export async function searchUsers(
  client: TypedSupabaseClient,
  query: string,
  { signal }: { signal?: AbortSignal } = {},
): Promise<UserSearchResult[]> {
  const request = client.rpc("search_users", { query });
  const { data, error } = await (signal
    ? request.abortSignal(signal)
    : request);
  if (error) throw error;
  return z.array(userSearchRowSchema).parse(data);
}
