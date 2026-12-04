import type { Enums } from "@/types/database";

import type { ReactNode } from "react";

/**
 * How the signed-in user relates to another user (`search_users`, E05-T01):
 * `pending_out` = I asked them, `pending_in` = they asked me. A declined
 * request reads as `none` for both sides.
 */
export type BuddyRelation = Enums<"buddy_relation">;

/** One row of the Add-buddy search (`search_users`); never an email. */
export interface UserSearchResult {
  id: string;
  displayName: string;
  /** The profile photo; `null` shows the initials. */
  avatarUrl: string | null;
  relation: BuddyRelation;
}

/**
 * What `sendBuddyRequest()` did. Sending again or to a buddy isn't an
 * error for the user, it only tells them the current state.
 */
export type SendBuddyRequestOutcome =
  /** A new pending request (or a new one after their own decline). */
  | { status: "requested" }
  /** They had already asked: the request was accepted, you are buddies. */
  | { status: "became_buddies" }
  | { status: "already_requested" }
  | { status: "already_buddies" }
  /**
   * They declined your request less than 30 days ago; a new one can be sent
   * from `allowedAt` (ISO 8601, UTC).
   */
  | { status: "cooldown"; allowedAt: string };

export type UserSearchStatus = "idle" | "loading" | "success" | "error";

export interface UserSearchState {
  /** `idle`: nothing searchable typed yet (or the user isn't loaded). */
  status: UserSearchStatus;
  users: readonly UserSearchResult[];
  /** Shows the relation an action just produced, without searching again. */
  setRelation: (userId: string, relation: BuddyRelation) => void;
  /** Searches the current query again, keeping the results on screen. */
  refresh: () => void;
  /** Searches the current query again after an error, showing loading. */
  retry: () => void;
}

/** The latest settled search, kept with the query it answers. */
export interface UserSearchResponse {
  query: string;
  users: readonly UserSearchResult[];
  isError: boolean;
}

export interface UserSearchResultRowProps {
  user: UserSearchResult;
  onRelationChange: (userId: string, relation: BuddyRelation) => void;
  /** The relation shown was stale (e.g. the request was cancelled meanwhile). */
  onRelationOutdated: () => void;
}

export interface BuddyRequestActionsOptions {
  onRelationChange: (userId: string, relation: BuddyRelation) => void;
  onRelationOutdated: () => void;
}

export interface RelationStatusProps {
  icon: ReactNode;
  children: ReactNode;
}

export interface SearchResultsProps {
  search: UserSearchState;
}
