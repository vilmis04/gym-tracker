"use server";

import { refresh } from "next/cache";

import { withAction } from "@/lib/actions/with-action";
import { getSignedInUserId } from "@/lib/auth/get-signed-in-user-id";
import { AppError, ErrorCode } from "@/lib/errors";
import { createServerClient } from "@/lib/supabase/server";

import { listSessionHistory } from "./queries";
import {
  createSessionInputSchema,
  inviteToSessionInputSchema,
  loadSessionHistoryPageInputSchema,
  removeSessionParticipantInputSchema,
  sessionActionInputSchema,
  updateSessionDetailsInputSchema,
} from "./schemas";

import type {
  CreateSessionOutcome,
  InviteStatusChange,
  SessionHistoryPage,
  SessionStatusChange,
} from "./sessions.types";
import type { PostgrestError } from "@supabase/supabase-js";

/**
 * Creates a session owned by the signed-in user and invites the chosen
 * buddies (E07-T02), all or nothing: the `create_gym_session` RPC inserts
 * the session and the invitations in one transaction under the user's RLS
 * (E07-T01: the owner becomes an accepted participant; only buddies can be
 * invited). **Start now** creates it `active` (started now), **Plan for
 * later** `planned` at `scheduledAt`. Returns the new session's id; the form
 * then opens the session page.
 *
 * - Signed out → `UNAUTHORIZED`
 * - A planned time in the past, a title or location over 100 characters →
 *   `VALIDATION` with the field (`scheduledAt`, `title`, `location`)
 * - Someone who isn't (or is no longer) a buddy among the invitees →
 *   `FORBIDDEN`, nothing created; the page re-renders (`refresh()`) so the
 *   form shows the current buddies
 */
export const createSession = withAction(
  createSessionInputSchema,
  async (input): Promise<CreateSessionOutcome> => {
    const userId = await getSignedInUserId();
    if (!userId) throw new AppError(ErrorCode.UNAUTHORIZED);

    const { data, error } = await createServerClient().rpc(
      "create_gym_session",
      {
        session_status: input.status,
        invitee_ids: input.inviteeIds,
        session_title: input.title,
        session_location: input.location,
        session_scheduled_at:
          input.status === "planned" ? input.scheduledAt : undefined,
      },
    );
    if (error?.code === FORBIDDEN_POSTGRES_CODE) refresh();
    if (error) throw error;
    return { sessionId: data };
  },
);

/**
 * The next page of the Sessions page's History tab (E07-T03), after
 * `cursor` (the previous page's `nextCursor`), as the list scrolls. A read,
 * but called from the browser, hence a Server Action; the page renders the
 * first page itself.
 *
 * - Signed out → `UNAUTHORIZED`
 * - A malformed cursor → `VALIDATION`
 */
export const loadSessionHistoryPage = withAction(
  loadSessionHistoryPageInputSchema,
  async ({ cursor }): Promise<SessionHistoryPage> => {
    const userId = await getSignedInUserId();
    if (!userId) throw new AppError(ErrorCode.UNAUTHORIZED);
    return listSessionHistory(cursor);
  },
);

/**
 * Accepts the signed-in user's invitation to a session (E07-T04: the
 * Invitations tab and the session page's banner): they become a member, so
 * the session moves to their Upcoming tab and they can log in it (E08).
 *
 * - Signed out → `UNAUTHORIZED`
 * - No pending invitation (answered elsewhere, removed, never invited) →
 *   `NOT_FOUND`
 * - The session was completed or cancelled meanwhile → `CONFLICT`
 */
export const acceptSessionInvitation = withAction(
  sessionActionInputSchema,
  ({ sessionId }) =>
    changeOwnInviteStatus({ sessionId, from: "invited", to: "accepted" }),
);

/**
 * Declines the signed-in user's invitation (E07-T04). The session
 * disappears for them (RLS) and the owner sees "Declined"; the session page
 * then sends them to the Invitations tab.
 *
 * - Signed out → `UNAUTHORIZED`
 * - No pending invitation (answered elsewhere, removed) → `NOT_FOUND`
 */
export const declineSessionInvitation = withAction(
  sessionActionInputSchema,
  ({ sessionId }) =>
    changeOwnInviteStatus({ sessionId, from: "invited", to: "declined" }),
);

/**
 * Leaves a session the signed-in user had joined (E07-T04). They no longer
 * see it (RLS) and can't log in it; the owner sees "Left". Sets they
 * already logged stay theirs (E08). The owner can't leave: they cancel the
 * session instead (E07-T05), so the UI doesn't offer it to them.
 *
 * - Signed out → `UNAUTHORIZED`
 * - Not a member any more (left elsewhere, removed) → `NOT_FOUND`
 * - The owner → `FORBIDDEN`
 * - A cancelled session → `CONFLICT`; a locked one (completed more than 7
 *   days ago, E07-T06) → `LOCKED`: who took part can't change any more
 */
export const leaveSession = withAction(
  sessionActionInputSchema,
  ({ sessionId }) =>
    changeOwnInviteStatus({ sessionId, from: "accepted", to: "left" }),
);

/**
 * Starts a planned session (E07-T05, any member): it becomes active and its
 * start time is now.
 *
 * - Signed out → `UNAUTHORIZED`
 * - Not planned any more (started or cancelled meanwhile) or not a member →
 *   `NOT_FOUND`
 */
export const startSession = withAction(
  sessionActionInputSchema,
  ({ sessionId }) =>
    changeSessionStatus({ sessionId, from: ["planned"], to: "active" }),
);

/**
 * Completes an active session (E07-T05, any member, after the page's
 * confirmation). It can be reopened within the edit window (7 days).
 *
 * - Signed out → `UNAUTHORIZED`
 * - Not active any more (completed or cancelled meanwhile) or not a member
 *   → `NOT_FOUND`
 */
export const completeSession = withAction(
  sessionActionInputSchema,
  ({ sessionId }) =>
    changeSessionStatus({ sessionId, from: ["active"], to: "completed" }),
);

/**
 * Reopens a completed session (E07-T05, any member): active again, so
 * people can fix or add what they logged. Only while it is editable
 * (`is_session_editable()`: within 7 days of completion, E07-T06).
 *
 * - Signed out → `UNAUTHORIZED`
 * - Not completed any more (reopened meanwhile) or not a member →
 *   `NOT_FOUND`
 * - Completed more than 7 days ago → `LOCKED` (`session_locked`)
 */
export const reopenSession = withAction(
  sessionActionInputSchema,
  ({ sessionId }) =>
    changeSessionStatus({ sessionId, from: ["completed"], to: "active" }),
);

/**
 * Cancels a planned or active session (E07-T05, the owner only, after the
 * page's confirmation). It stays in everyone's History, read-only.
 *
 * - Signed out → `UNAUTHORIZED`
 * - Already completed or cancelled meanwhile, or not a member → `NOT_FOUND`
 * - Not the owner → `FORBIDDEN` (`session_cancel_owner_only`)
 */
export const cancelSession = withAction(
  sessionActionInputSchema,
  ({ sessionId }) =>
    changeSessionStatus({
      sessionId,
      from: ["planned", "active"],
      to: "cancelled",
    }),
);

/**
 * Saves the owner's **Edit details** (E07-T05): title and location (empty
 * clears them: the default title is shown again), and for a planned session
 * the time (`scheduledAt`, in the future).
 *
 * - Signed out → `UNAUTHORIZED`
 * - Too long a text, a past time → `VALIDATION` with the field
 * - Cancelled meanwhile, a time for a session that isn't planned (any more),
 *   or a session the user can't see → `NOT_FOUND`
 * - Not the owner → `FORBIDDEN` (`session_details_owner_only`)
 * - A locked session (completed more than 7 days ago, E07-T06) → `LOCKED`
 *   (`session_locked`)
 */
export const updateSessionDetails = withAction(
  updateSessionDetailsInputSchema,
  async ({ sessionId, title, location, scheduledAt }): Promise<void> => {
    const userId = await getSignedInUserId();
    if (!userId) throw new AppError(ErrorCode.UNAUTHORIZED);

    const query = createServerClient()
      .from("gym_sessions")
      .update(
        scheduledAt === undefined
          ? { title, location }
          : { title, location, scheduled_at: scheduledAt },
      )
      .eq("id", sessionId);
    const { error } = await (
      scheduledAt === undefined
        ? query.neq("status", "cancelled")
        : query.eq("status", "planned")
    )
      .select("id")
      .single();
    refresh();
    if (error) throw toSessionError(error);
  },
);

/**
 * Invites buddies to a session the signed-in user owns (E07-T05: **Invite
 * buddies**), re-inviting anyone who declined, left or was removed; people
 * already going or invited are left as they are. All or nothing (the
 * `invite_to_gym_session` RPC).
 *
 * - Signed out → `UNAUTHORIZED`
 * - Not the owner, the session isn't planned or active any more, or someone
 *   who isn't (or is no longer) a buddy → `FORBIDDEN`, nobody invited
 */
export const inviteToSession = withAction(
  inviteToSessionInputSchema,
  async ({ sessionId, inviteeIds }): Promise<void> => {
    const userId = await getSignedInUserId();
    if (!userId) throw new AppError(ErrorCode.UNAUTHORIZED);

    const { error } = await createServerClient().rpc("invite_to_gym_session", {
      target_session_id: sessionId,
      invitee_ids: inviteeIds,
    });
    refresh();
    if (error) throw toSessionError(error);
  },
);

/**
 * Removes someone from a session the signed-in user owns (E07-T05): an
 * invitation or a member. They lose access at once (RLS); sets they logged
 * stay theirs (E08). Their page sends them to the Sessions page.
 *
 * - Signed out → `UNAUTHORIZED`
 * - Not invited or going any more (answered, left or removed meanwhile), or
 *   not the owner (RLS shows them no such row) → `NOT_FOUND`
 * - The owner themselves → `FORBIDDEN` (`session_owner_cannot_leave`)
 * - A cancelled session → `CONFLICT`; a locked one (completed more than 7
 *   days ago, E07-T06) → `LOCKED`
 */
export const removeSessionParticipant = withAction(
  removeSessionParticipantInputSchema,
  async ({ sessionId, userId: participantId }): Promise<void> => {
    const userId = await getSignedInUserId();
    if (!userId) throw new AppError(ErrorCode.UNAUTHORIZED);

    const { error } = await createServerClient()
      .from("session_participants")
      .update({ invite_status: "removed" })
      .eq("session_id", sessionId)
      .eq("user_id", participantId)
      .in("invite_status", ["invited", "accepted"])
      .select("session_id")
      .single();
    refresh();
    if (error) throw toSessionError(error);
  },
);

// A status change of a session the signed-in user is a member of. The
// expected current status (`from`) makes a change someone else made first
// "no row updated" (PGRST116 → NOT_FOUND) instead of a second transition
// (complete after a cancel); `refresh()` (also on failure) shows the
// database's state.
const changeSessionStatus = async ({
  sessionId,
  from,
  to,
}: SessionStatusChange): Promise<void> => {
  const userId = await getSignedInUserId();
  if (!userId) throw new AppError(ErrorCode.UNAUTHORIZED);

  const { error } = await createServerClient()
    .from("gym_sessions")
    .update({ status: to })
    .eq("id", sessionId)
    .in("status", from)
    .select("id")
    .single();
  refresh();
  if (error) throw toSessionError(error);
};

// The session triggers raise with a stable key as the message (E07-T01,
// E07-T05, E07-T06); unknown errors pass through (`withAction()`: 42501 → FORBIDDEN,
// PGRST116 → NOT_FOUND, anything else UNKNOWN and reported).
const toSessionError = (error: PostgrestError): unknown => {
  switch (error.message) {
    case "session_cancel_owner_only":
    case "session_details_owner_only":
    case "session_participant_removal_owner_only":
    case "session_owner_cannot_leave":
      return new AppError(ErrorCode.FORBIDDEN, { cause: error });
    case "session_status_transition_invalid":
    case "session_invite_status_transition_invalid":
    case "session_cancelled_read_only":
      return new AppError(ErrorCode.CONFLICT, { cause: error });
    case "session_locked":
      return new AppError(ErrorCode.LOCKED, { cause: error });
    default:
      return error;
  }
};

// Every answer ends with `refresh()` (also when it fails: the invitation
// may have changed meanwhile), so the page re-renders with the database's
// state in the same response: the Invitations tab's count, Home's row and
// Upcoming, or the session page (which sends people who can no longer see
// the session to the Sessions page).
const changeOwnInviteStatus = async ({
  sessionId,
  from,
  to,
}: InviteStatusChange): Promise<void> => {
  const userId = await getSignedInUserId();
  if (!userId) throw new AppError(ErrorCode.UNAUTHORIZED);

  const { error } = await createServerClient()
    .from("session_participants")
    .update({ invite_status: to })
    .eq("session_id", sessionId)
    .eq("user_id", userId)
    .eq("invite_status", from)
    // `.single()` turns "no row updated" into PGRST116 → NOT_FOUND.
    .select("session_id")
    .single();
  refresh();
  if (error) throw toInviteStatusError(error);
};

// The invitation triggers raise with a stable key as the message (E07-T01,
// E07-T04, E07-T06); the filters above make most of them races, not user
// mistakes.
const toInviteStatusError = (error: PostgrestError): unknown => {
  switch (error.message) {
    case "session_owner_cannot_leave":
    case "session_invitation_response_invitee_only":
      return new AppError(ErrorCode.FORBIDDEN, { cause: error });
    case "session_invite_status_transition_invalid":
    case "session_invitation_closed":
    case "session_cancelled_read_only":
      return new AppError(ErrorCode.CONFLICT, { cause: error });
    case "session_locked":
      return new AppError(ErrorCode.LOCKED, { cause: error });
    default:
      return error;
  }
};

// insufficient_privilege: RLS refused an invitation (not a buddy).
const FORBIDDEN_POSTGRES_CODE = "42501";
