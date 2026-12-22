import type { ErrorCode } from "@/lib/errors";
import type { Locale } from "@/lib/i18n/i18n.types";

import type { buddyRelationSchema } from "./schemas";
import type { ReactNode, RefObject } from "react";
import type * as z from "zod/mini";

/**
 * How the signed-in user relates to another user:
 * `pending_out` = I asked them, `pending_in` = they asked me. A declined
 * request reads as `none` for both sides.
 */
export type BuddyRelation = z.infer<typeof buddyRelationSchema>;

/** One row of the Add-buddy search; never an email. */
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

/**
 * Where a buddy invite link leads (E05-T05): `invalid` for an unknown,
 * regenerated or malformed code, `own` for the signed-in user's own link,
 * else the inviter with their relation to the signed-in user.
 */
export type BuddyInvite =
  | { status: "invalid" }
  | { status: "own" }
  | { status: "found"; inviter: UserSearchResult };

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
  /**
   * When the latest completed session you both took part in (accepted)
   * started (ISO 8601); `null` when you haven't trained together.
   */
  lastTrainedTogetherAt: string | null;
}

/**
 * Everything the Buddies page shows (E05-T03), read in one query: incoming
 * and outgoing requests newest first; buddies in no particular order
 * (`BuddyList` sorts them in the user's language, E05-T04).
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
  /** Why the search failed; `null` unless `status` is `error`. */
  error: ErrorCode | null;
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
  error: ErrorCode | null;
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

/** The lists the Buddies page body changes optimistically. */
export type BuddyLists = Pick<BuddiesOverview, "incomingRequests" | "buddies">;

/** A change shown before the server confirms it (`useOptimistic`). */
export type OptimisticBuddiesChange =
  | {
      type: "answer";
      request: BuddyRequest;
      answer: RequestAnswer;
      /** When it was answered: "Buddies since" of an optimistic buddy. */
      answeredAt: string;
    }
  | { type: "remove"; connectionId: string };

export interface BuddiesPageContentProps {
  incomingRequests: readonly BuddyRequest[];
  /** For the empty state's "Add buddy" sheet (E05-T04). */
  outgoingRequests: readonly BuddyRequest[];
  /** For the empty state's "Add buddy" sheet (E05-T05). */
  inviteCode: string | null;
  buddies: readonly Buddy[];
}

export interface IncomingRequestCardProps {
  request: BuddyRequest;
  onAnswer: (request: BuddyRequest, answer: RequestAnswer) => void;
}

export interface BuddyListProps {
  buddies: readonly Buddy[];
  onRemove: (buddy: Buddy) => void;
}

export interface BuddyRowProps {
  buddy: Buddy;
  onRemove: (buddy: Buddy) => void;
}

export interface RemoveBuddyDialogProps {
  /** The buddy's display name. */
  name: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Called once the dialog has closed after **Remove**. */
  onConfirmed: () => void;
  /** Where focus goes when the dialog closes without removing. */
  returnFocusRef: RefObject<HTMLElement | null>;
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
  /**
   * The user's invite code for "Share my invite"; `null` hides the section.
   */
  inviteCode: string | null;
  /**
   * `icon`: the header's round + (default); `labelled`: a "+ Add buddy"
   * button, for the empty state (E05-T04).
   */
  variant?: AddBuddyButtonVariant;
  /** Opens the sheet on the first render (`?add=1`, Home's onboarding). */
  isInitiallyOpen?: boolean;
  /** Called when the sheet closes. */
  onClose?: () => void;
}

export type AddBuddyButtonVariant = "icon" | "labelled";

export interface UserSearchProps {
  /** Shown below the idle state, while nothing searchable is typed. */
  idleContent?: ReactNode;
}

export interface PendingBuddyRequestsLinkProps {
  /** Incoming pending requests; the row is hidden at 0. */
  count: number;
}

export interface BuddyInviteLinkInput {
  /** The language the link opens in (the sharer's). */
  locale: Locale;
  inviteCode: string;
}

export interface ShareInviteSectionProps {
  inviteCode: string;
}

export interface InviteQrCodeProps {
  /** The text encoded, the invite link. */
  value: string;
  /** Accessible name of the image. */
  label: string;
}

export interface RegenerateInviteDialogProps {
  isRegenerating: boolean;
  /** Called after **Regenerate** in the confirmation. */
  onConfirm: () => void;
}

export interface BuddyInviteCardProps {
  inviter: UserSearchResult;
}

export interface InviteMessageProps {
  icon: ReactNode;
  title: string;
  description: string;
  /** The way on, e.g. a link to the Buddies page. */
  action: ReactNode;
}

/**
 * What a realtime change of the user's buddy connections tells them
 * (E05-T06): someone asked them, or someone accepted their request.
 */
export interface BuddyNotification {
  type: BuddyNotificationType;
  /** The name of the person who asked or accepted. */
  otherUserName: string;
  /**
   * Same key for the same event (row, status and when it got that status),
   * so it is shown once however often it arrives; a new request after a
   * decline has a new key.
   */
  key: string;
}

/** Input of the buddy request actions: the other user's id. */
export interface BuddyActionInput {
  userId: string;
}

/** Input of `removeBuddy()`: the accepted connection's id. */
export interface RemoveBuddyInput {
  connectionId: string;
}

export type BuddyNotificationType = "request_received" | "request_accepted";

export interface BuddyNotificationsProps {
  children: ReactNode;
}
