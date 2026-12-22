import * as z from "zod/mini";

import { userIdSchema } from "@/features/buddies/schemas";
import { requestJson } from "@/lib/http/request-json";
import { type Result } from "@/lib/result";

import {
  createdSessionSchema,
  sessionDetailsSchema,
  sessionFormSchema,
  sessionIdSchema,
  sessionInviteSchema,
  sessionStatusChangeSchema,
} from "./schemas";

import type {
  CreatedSession,
  InvitationAnswer,
  SessionActionInput,
  SessionDetailsInput,
  SessionFormValues,
  SessionInvitationAnswerInput,
  SessionInviteInput,
  SessionParticipantInput,
  SessionStatusChangeInput,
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
 * - A locked session (completed more than 7 days ago) → `LOCKED`
 */
export function leaveSession({
  sessionId,
}: SessionActionInput): Promise<Result<undefined>> {
  return postToSession(sessionId, "leave");
}

/**
 * Saves the owner's edit of a session's title and location and, for a
 * planned session, its time (`scheduledAt` left out: unchanged).
 *
 * - Fields breaking sessionDetailsSchema → `VALIDATION` (checked before
 *   sending), as is a time that isn't in the future
 * - Not the owner → `FORBIDDEN`
 * - A cancelled session, or a new time for one that started → `CONFLICT`
 * - A locked session (completed more than 7 days ago) → `LOCKED`
 */
export async function updateSessionDetails({
  sessionId,
  ...values
}: SessionDetailsInput): Promise<Result<undefined>> {
  const parsedValues = sessionDetailsSchema.safeParse(values);
  if (!parsedValues.success) return { ok: false, error: "VALIDATION" };
  return sendToSession(sessionId, "PATCH", "", parsedValues.data);
}

/**
 * **Start** (`active`), **Complete** (`completed`), **Reopen** (`active`
 * again) or **Cancel session** (`cancelled`). Any member starts, completes
 * and reopens; only the owner cancels. The status the session already has
 * succeeds without a change.
 *
 * - Not the owner cancelling, or only invited → `FORBIDDEN`
 * - Not in the session (any more) → `NOT_FOUND`
 * - A change the lifecycle doesn't allow (it changed meanwhile) → `CONFLICT`
 * - A reopen after the edit window → `LOCKED`
 */
export function changeSessionStatus({
  sessionId,
  status,
}: SessionStatusChangeInput): Promise<Result<undefined>> {
  const body = sessionStatusChangeSchema.safeParse({ status });
  if (!body.success) return Promise.resolve({ ok: false, error: "VALIDATION" });
  return sendToSession(sessionId, "POST", "/status", body.data);
}

/**
 * Invites more of the owner's buddies to a planned or active session, all
 * or nothing.
 *
 * - Someone who isn't the owner's buddy (any more) → `FORBIDDEN`
 * - A session that ended or was cancelled → `CONFLICT`
 */
export function inviteBuddiesToSession({
  sessionId,
  buddyIds,
}: SessionInviteInput): Promise<Result<undefined>> {
  const body = sessionInviteSchema.safeParse({ buddyIds });
  if (!body.success) return Promise.resolve({ ok: false, error: "VALIDATION" });
  return sendToSession(sessionId, "POST", "/participants", body.data);
}

/**
 * Takes someone out of the owner's session: a participant loses access
 * (the sets they logged stay theirs), an invitee's invitation is withdrawn.
 *
 * - Not in or invited (any more) → `NOT_FOUND`
 * - Not the owner → `FORBIDDEN`; the owner themselves or a cancelled
 *   session → `CONFLICT`
 * - A locked session (completed more than 7 days ago) → `LOCKED`
 */
export function removeSessionParticipant({
  sessionId,
  userId,
}: SessionParticipantInput): Promise<Result<undefined>> {
  const parsedUserId = userIdSchema.safeParse(userId);
  if (!parsedUserId.success) {
    return Promise.resolve({ ok: false, error: "NOT_FOUND" });
  }
  return sendToSession(
    sessionId,
    "DELETE",
    `/participants/${parsedUserId.data}`,
  );
}

const postToSession = (
  sessionId: string,
  change: InvitationAnswer | "leave",
): Promise<Result<undefined>> => sendToSession(sessionId, "POST", `/${change}`);

const sendToSession = async (
  sessionId: string,
  method: "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<Result<undefined>> => {
  const parsedSessionId = sessionIdSchema.safeParse(sessionId);
  if (!parsedSessionId.success) return { ok: false, error: "NOT_FOUND" };
  return requestJson({
    method,
    url: `/actions/sessions/${parsedSessionId.data}${path}`,
    body,
    schema: z.undefined(),
  });
};
