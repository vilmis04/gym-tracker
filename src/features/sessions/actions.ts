"use server";

import { refresh } from "next/cache";

import { withAction } from "@/lib/actions/with-action";
import { getSignedInUserId } from "@/lib/auth/get-signed-in-user-id";
import { AppError, ErrorCode } from "@/lib/errors";
import { createServerClient } from "@/lib/supabase/server";

import { createSessionInputSchema } from "./schemas";

import type { CreateSessionOutcome } from "./sessions.types";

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

// insufficient_privilege: RLS refused an invitation (not a buddy).
const FORBIDDEN_POSTGRES_CODE = "42501";
