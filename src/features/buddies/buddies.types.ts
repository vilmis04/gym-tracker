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

/** Another user as the request cards and lists show them. */
export interface BuddyUser {
  id: string;
  displayName: string;
  /** The profile photo; `null` shows the initials. */
  avatarUrl: string | null;
}

/** A pending request, incoming (from `user`) or outgoing (to `user`). */
export interface BuddyRequest {
  connectionId: string;
  user: BuddyUser;
  /** When it was sent (ISO 8601). */
  sentAt: string;
}

/** An accepted connection. */
export interface Buddy {
  connectionId: string;
  user: BuddyUser;
  /** When the request was accepted (ISO 8601). */
  buddiesSince: string;
}

/**
 * Everything the Buddies page shows (E05-T03), read in one query: incoming
 * and outgoing requests newest first, buddies most recent first.
 */
export interface BuddiesOverview {
  incomingRequests: readonly BuddyRequest[];
  outgoingRequests: readonly BuddyRequest[];
  buddies: readonly Buddy[];
}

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

/** How the user answers an incoming request. */
export type RequestAnswer = "accept" | "decline";

/** An answer shown before the server confirms it (`useOptimistic`). */
export interface OptimisticRequestAnswer {
  request: BuddyRequest;
  answer: RequestAnswer;
  /** When it was answered: "Buddies since" of an optimistic buddy. */
  answeredAt: string;
}

export interface BuddiesPageContentProps {
  incomingRequests: readonly BuddyRequest[];
  buddies: readonly Buddy[];
}

export interface IncomingRequestCardProps {
  request: BuddyRequest;
  onAnswer: (request: BuddyRequest, answer: RequestAnswer) => void;
}

export interface BuddyListProps {
  buddies: readonly Buddy[];
}

export interface OutgoingRequestListProps {
  requests: readonly BuddyRequest[];
}

export interface OutgoingRequestRowProps {
  request: BuddyRequest;
  onCancel: (request: BuddyRequest) => void;
}

export interface AddBuddyButtonProps {
  /** The user's pending sent requests, listed in the sheet (E05-T03). */
  outgoingRequests: readonly BuddyRequest[];
}

export interface UserSearchProps {
  /** Shown below the idle state, while nothing searchable is typed. */
  idleContent?: ReactNode;
}

export interface PendingBuddyRequestsLinkProps {
  /** Incoming pending requests; the row is hidden at 0. */
  count: number;
}
