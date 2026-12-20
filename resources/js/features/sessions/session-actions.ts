import { z } from "zod";

import { requestJson } from "@/lib/http/request-json";
import { type Result } from "@/lib/result";

import {
  createdSessionSchema,
  sessionFormSchema,
  sessionIdSchema,
} from "./schemas";

import type {
  CreatedSession,
  InvitationAnswer,
  SessionActionInput,
  SessionFormValues,
  SessionInvitationAnswerInput,
} from "./sessions.types";

/**
 * Creates a session with the signed-in user as its owner and invites the
 * chosen buddies (all or nothing), returning the new session's id.
 *
 * - Fields breaking sessionFormSchema → `VALIDATION` (checked before
 *   sending), as is **Plan for later** with a time that isn't in the future
 * - Someone who isn't the user's buddy (any more) → `FORBIDDEN`
 */
export async function createSession(
  values: SessionFormValues,
): Promise<Result<CreatedSession>> {
  const parsedValues = sessionFormSchema.safeParse(values);
  if (!parsedValues.success) return { ok: false, error: "VALIDATION" };
  return requestJson({
    method: "POST",
    url: "/actions/sessions",
    body: parsedValues.data,
    schema: createdSessionSchema,
  });
}

/**
 * Answers the signed-in user's invitation. **Accept** joins the session: it
 * moves to their Upcoming tab and they can log in it. **Decline** turns it
 * down: the session disappears for them and the owner sees "Declined".
 *
 * - No open invitation (answered, withdrawn), or not a session id → `NOT_FOUND`
 * - Accepting a session that ended or was cancelled meanwhile → `CONFLICT`
 */
export function answerSessionInvitation({
  sessionId,
  answer,
}: SessionInvitationAnswerInput): Promise<Result<undefined>> {
  return postToSession(sessionId, answer);
}

/**
 * Leaves a session the user joined: they no longer see it; the sets they
 * logged stay theirs.
 *
 * - Not in the session (any more), or not a session id → `NOT_FOUND`
 * - Only invited (decline instead) → `FORBIDDEN`
 * - The owner (who cancels instead) → `CONFLICT`
 */
export function leaveSession({
  sessionId,
}: SessionActionInput): Promise<Result<undefined>> {
  return postToSession(sessionId, "leave");
}

const postToSession = async (
  sessionId: string,
  change: InvitationAnswer | "leave",
): Promise<Result<undefined>> => {
  const parsedSessionId = sessionIdSchema.safeParse(sessionId);
  if (!parsedSessionId.success) return { ok: false, error: "NOT_FOUND" };
  return requestJson({
    method: "POST",
    url: `/actions/sessions/${parsedSessionId.data}/${change}`,
    schema: z.undefined(),
  });
};
