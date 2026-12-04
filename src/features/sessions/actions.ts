"use server";

import { refresh } from "next/cache";

import { withAction } from "@/lib/actions/with-action";
import { getSignedInUserId } from "@/lib/auth/get-signed-in-user-id";
import { AppError, ErrorCode } from "@/lib/errors";
import { createServerClient } from "@/lib/supabase/server";

import { listSessionHistory } from "./queries";
import {
  createSessionInputSchema,
  loadSessionHistoryPageInputSchema,
  sessionActionInputSchema,
} from "./schemas";

import type {
  CreateSessionOutcome,
  InviteStatusChange,
  SessionHistoryPage,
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
 */
export const leaveSession = withAction(
  sessionActionInputSchema,
  ({ sessionId }) =>
    changeOwnInviteStatus({ sessionId, from: "accepted", to: "left" }),
);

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
// E07-T04); the filters above make most of them races, not user mistakes.
const toInviteStatusError = (error: PostgrestError): unknown => {
  switch (error.message) {
    case "session_owner_cannot_leave":
    case "session_invitation_response_invitee_only":
      return new AppError(ErrorCode.FORBIDDEN, { cause: error });
    case "session_invite_status_transition_invalid":
    case "session_invitation_closed":
      return new AppError(ErrorCode.CONFLICT, { cause: error });
    default:
      return error;
  }
};

// insufficient_privilege: RLS refused an invitation (not a buddy).
const FORBIDDEN_POSTGRES_CODE = "42501";
