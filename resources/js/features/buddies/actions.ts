import * as z from "zod/mini";

import { requestJson } from "@/lib/http/request-json";
import { type Result } from "@/lib/result";

import {
  removeBuddyInputSchema,
  sendBuddyRequestOutcomeSchema,
  userIdSchema,
} from "./schemas";

import type {
  BuddyActionInput,
  RemoveBuddyInput,
  SendBuddyRequestOutcome,
} from "./buddies.types";

// The buddy endpoints (routes/web.go → actions). The signed-in user always
// comes from the session, never from the input. Callers reload the page
// afterwards (`router.reload()`), so its lists show the database's state.

/**
 * Sends a buddy request to `userId`, atomically per pair: a new request,
 * or, when they had already asked you, accepts theirs, so you become buddies
 * at once. Sending again, or to a buddy, isn't a failure: the outcome says
 * so. A decline is final for 30 days (`cooldown`).
 *
 * - Signed out → `UNAUTHORIZED`
 * - Yourself, or not a user id → `VALIDATION`
 * - No such user → `NOT_FOUND`
 */
export function sendBuddyRequest({
  userId,
}: BuddyActionInput): Promise<Result<SendBuddyRequestOutcome>> {
  return withUserId(userId, (id) =>
    requestJson({
      method: "POST",
      url: buddyRequestUrl(id),
      schema: sendBuddyRequestOutcomeSchema,
    }),
  );
}

/**
 * Accepts the pending request `userId` sent you.
 *
 * - No pending request from them (cancelled or answered meanwhile) → `NOT_FOUND`
 */
export function acceptBuddyRequest({
  userId,
}: BuddyActionInput): Promise<Result<undefined>> {
  return withUserId(userId, (id) =>
    requestJson({
      method: "POST",
      url: `${buddyRequestUrl(id)}/accept`,
      schema: z.undefined(),
    }),
  );
}

/**
 * Declines the pending request `userId` sent you. They can't ask again for
 * 30 days, and to them it simply disappears.
 *
 * - No pending request from them → `NOT_FOUND`
 */
export function declineBuddyRequest({
  userId,
}: BuddyActionInput): Promise<Result<undefined>> {
  return withUserId(userId, (id) =>
    requestJson({
      method: "POST",
      url: `${buddyRequestUrl(id)}/decline`,
      schema: z.undefined(),
    }),
  );
}

/**
 * Cancels the pending request you sent to `userId`.
 *
 * - No pending request to them (accepted, declined or cancelled meanwhile)
 *   → `NOT_FOUND`
 */
export function cancelBuddyRequest({
  userId,
}: BuddyActionInput): Promise<Result<undefined>> {
  return withUserId(userId, (id) =>
    requestJson({
      method: "DELETE",
      url: buddyRequestUrl(id),
      schema: z.undefined(),
    }),
  );
}

/**
 * Removes a buddy. Idempotent: if the connection is already gone, there is
 * nothing left to remove, which is what the user asked for.
 *
 * - Not a connection id → `VALIDATION`
 */
export async function removeBuddy(
  input: RemoveBuddyInput,
): Promise<Result<undefined>> {
  const parsedInput = removeBuddyInputSchema.safeParse(input);
  if (!parsedInput.success) return { ok: false, error: "VALIDATION" };
  return requestJson({
    method: "DELETE",
    url: `/actions/buddies/${parsedInput.data.connectionId}`,
    schema: z.undefined(),
  });
}

/**
 * Gives the signed-in user a new invite code and returns it: links and QR
 * codes shared before find nobody from now on ("Link no longer valid").
 */
export function regenerateInviteCode(): Promise<Result<string>> {
  return requestJson({
    method: "POST",
    url: "/actions/buddies/invite-code",
    schema: z.string(),
  });
}

const buddyRequestUrl = (userId: string) =>
  `/actions/buddies/requests/${userId}`;

const withUserId = async <T>(
  userId: string,
  send: (id: string) => Promise<Result<T>>,
): Promise<Result<T>> => {
  const parsedUserId = userIdSchema.safeParse(userId);
  if (!parsedUserId.success) return { ok: false, error: "VALIDATION" };
  return send(parsedUserId.data);
};
