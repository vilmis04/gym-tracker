"use client";

import { useCallback, useEffect, useState } from "react";

import { useAccount } from "@/components/common/auth/account-context";
import { useSupabaseBrowserClient } from "@/components/common/auth/use-supabase-browser-client";
import { SEARCH_DEBOUNCE_MS } from "@/components/ui/combobox/use-combobox-search";

import { useBuddyConnectionsVersion } from "./buddy-connections-version";
import { SEARCH_MIN_QUERY_LENGTH, searchUsers } from "../search-users";

import type {
  BuddyRelation,
  UserSearchResponse,
  UserSearchState,
} from "../buddies.types";

/**
 * The Add-buddy search (E05-T02), like the Combobox's search
 * (`useComboboxSearch`): `search_users` runs 200 ms after the query last
 * changed, the previous request is aborted, and only the answer for the
 * current query is shown (a slow answer to an older query can't overwrite a
 * newer one). Queries shorter than 3 characters aren't sent (`idle`), and
 * neither is anything before Clerk has loaded the user (it would run as
 * `anon`, which may not search).
 *
 * After an action, `setRelation()` shows the new relation at once; the next
 * search answer replaces it with the database's. When a buddy connection
 * changes elsewhere (E05-T06: a realtime change or the tab coming back),
 * the search runs again, keeping its results on screen meanwhile.
 */
export function useUserSearch(query: string): UserSearchState {
  const supabase = useSupabaseBrowserClient();
  const isSignedIn = useAccount() !== null;
  const trimmedQuery = query.trim();
  const isSearchable =
    isSignedIn && trimmedQuery.length >= SEARCH_MIN_QUERY_LENGTH;
  const [response, setResponse] = useState<UserSearchResponse | null>(null);
  const [searchCount, setSearchCount] = useState(0);
  const buddyConnectionsVersion = useBuddyConnectionsVersion();

  useEffect(() => {
    if (!isSearchable) return;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      searchUsers(supabase, trimmedQuery, { signal: controller.signal }).then(
        (users) => {
          if (controller.signal.aborted) return;
          setResponse({ query: trimmedQuery, users, isError: false });
        },
        () => {
          if (controller.signal.aborted) return;
          setResponse({ query: trimmedQuery, users: [], isError: true });
        },
      );
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timeoutId);
      controller.abort();
    };
    // `searchCount` (refresh / retry) and `buddyConnectionsVersion` only
    // re-run the search.
  }, [
    isSearchable,
    supabase,
    trimmedQuery,
    searchCount,
    buddyConnectionsVersion,
  ]);

  const setRelation = useCallback((userId: string, relation: BuddyRelation) => {
    setResponse(
      (current) =>
        current && {
          ...current,
          users: current.users.map((user) =>
            user.id === userId ? { ...user, relation } : user,
          ),
        },
    );
  }, []);

  const refresh = useCallback(() => {
    setSearchCount((count) => count + 1);
  }, []);

  const retry = useCallback(() => {
    setResponse(null);
    setSearchCount((count) => count + 1);
  }, []);

  const actions = { setRelation, refresh, retry };
  if (!isSearchable) return { status: "idle", users: NO_USERS, ...actions };
  if (response?.query !== trimmedQuery)
    return { status: "loading", users: NO_USERS, ...actions };
  if (response.isError) return { status: "error", users: NO_USERS, ...actions };
  return { status: "success", users: response.users, ...actions };
}

// One shared empty list, so memos keyed on `users` don't rerun.
const NO_USERS: readonly never[] = [];
