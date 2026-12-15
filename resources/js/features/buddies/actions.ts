"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { withAction } from "@/lib/actions/with-action";
import { getSignedInUserId } from "@/lib/auth/get-signed-in-user-id";
import { AppError } from "@/lib/errors";
import { createServerClient } from "@/lib/supabase/server";

import {
  buddyActionInputSchema,
  cooldownEndSchema,
  removeBuddyInputSchema,
} from "./schemas";

import type { SendBuddyRequestOutcome } from "./buddies.types";
import type { PostgrestError } from "@supabase/supabase-js";

// Every action ends with `refresh()` (also when it fails, e.g. a request
// answered meanwhile): the current page re-renders with the database's
// state in the same response, so the Buddies page's lists (E05-T03), whose
// optimistic changes last until then, end up showing the truth.

/**
 * Sends a buddy request to `userId` (E05-T02) with the
 * `send_buddy_request` RPC (E05-T01), which does it atomically per pair: a
 * new request, or, when they had already asked you, accepts theirs, so you
 * become buddies at once. Sending again, or to a buddy, isn't a failure: the
 * outcome says so. A decline is final for 30 days (`cooldown`).
 *
 * - Signed out or without Clerk keys → `UNAUTHORIZED`
 * - Yourself → `VALIDATION`
 * - No such user (profile deleted) → `NOT_FOUND`
 */
export const sendBuddyRequest = withAction(
  buddyActionInputSchema,
  async ({ userId }): Promise<SendBuddyRequestOutcome> => {
    await requireSignedInUserId();
    const { data, error } = await createServerClient().rpc(
      "send_buddy_request",
      { target_user_id: userId },
    );
    refresh();
    if (error) return toSendBuddyRequestOutcome(error);
    if (data === "buddy") return { status: "became_buddies" };
    return { status: "requested" };
  },
);

/**
 * Accepts the pending request `userId` sent you (E05-T02: the search row;
 * E05-T03: the incoming request card). RLS lets only the addressee
 * answer; `responded_at` is set by the database.
 *
 * - Signed out → `UNAUTHORIZED`
 * - No pending request from them (cancelled or answered meanwhile) →
 *   `NOT_FOUND`
 */
export const acceptBuddyRequest = withAction(
  buddyActionInputSchema,
  async ({ userId }) => {
    const signedInUserId = await requireSignedInUserId();
    const { error } = await createServerClient()
      .from("buddy_connections")
      .update({ status: "accepted" })
      .eq("requester_id", userId)
      .eq("addressee_id", signedInUserId)
      .eq("status", "pending")
      // `.single()` turns "no row updated" into PGRST116 → NOT_FOUND.
      .select("id")
      .single();
    refresh();
    if (error) throw error;
  },
);

/**
 * Declines the pending request `userId` sent you (E05-T03). The row stays as
 * `declined`: the requester can't ask again for 30 days (E05-T01), and to
 * them it simply disappears from their outgoing list (no reason shown).
 * RLS lets only the addressee answer.
 *
 * - Signed out → `UNAUTHORIZED`
 * - No pending request from them (cancelled or answered meanwhile) →
 *   `NOT_FOUND`
 */
export const declineBuddyRequest = withAction(
  buddyActionInputSchema,
  async ({ userId }) => {
    const signedInUserId = await requireSignedInUserId();
    const { error } = await createServerClient()
      .from("buddy_connections")
      .update({ status: "declined" })
      .eq("requester_id", userId)
      .eq("addressee_id", signedInUserId)
      .eq("status", "pending")
      .select("id")
      .single();
    refresh();
    if (error) throw error;
  },
);

/**
 * Cancels the pending request you sent to `userId` (E05-T02: the search row;
 * E05-T03: the outgoing list in the Add-buddy sheet). Deletes the row, so it disappears for
 * both users. Only a `pending` row: an accepted one is removed with "Remove
 * buddy" (E05-T04), and a declined one keeps its cooldown.
 *
 * - Signed out → `UNAUTHORIZED`
 * - No pending request to them (accepted, declined or cancelled meanwhile)
 *   → `NOT_FOUND`
 */
export const cancelBuddyRequest = withAction(
  buddyActionInputSchema,
  async ({ userId }) => {
    const signedInUserId = await requireSignedInUserId();
    const { error } = await createServerClient()
      .from("buddy_connections")
      .delete()
      .eq("requester_id", signedInUserId)
      .eq("addressee_id", userId)
      .eq("status", "pending")
      .select("id")
      .single();
    refresh();
    if (error) throw error;
  },
);

/**
 * Removes a buddy (E05-T04): deletes the accepted connection, so you
 * disappear from each other's lists. RLS lets either side delete it; only
 * an `accepted` row is touched (a pending one is cancelled or declined
 * instead). Nothing else references the connection, so past shared sessions
 * stay as they are (E07 must keep it that way: membership never depends on
 * a buddy connection once someone has joined).
 *
 * Idempotent: if the connection is already gone (the other user removed you
 * first, or it was never yours), there is nothing left to remove, which is
 * what the user asked for, so it succeeds.
 *
 * - Signed out → `UNAUTHORIZED`
 * - Not a connection id → `VALIDATION`
 */
export const removeBuddy = withAction(
  removeBuddyInputSchema,
  async ({ connectionId }) => {
    await requireSignedInUserId();
    const { error } = await createServerClient()
      .from("buddy_connections")
      .delete()
      .eq("id", connectionId)
      .eq("status", "accepted");
    refresh();
    if (error) throw error;
  },
);

/**
 * Gives the signed-in user a new invite code (E05-T05) with the
 * `regenerate_invite_code` RPC and returns it: links and QR codes shared
 * before find nobody from now on ("Link no longer valid"). The Add-buddy
 * sheet shows the new link after the `refresh()`.
 *
 * - Signed out → `UNAUTHORIZED`
 * - No profile yet → `NOT_FOUND`
 */
export const regenerateInviteCode = withAction(
  z.void(),
  async (): Promise<string> => {
    await requireSignedInUserId();
    const { data, error } = await createServerClient().rpc(
      "regenerate_invite_code",
    );
    refresh();
    if (error?.message === "profile_not_found") throw new AppError("NOT_FOUND");
    if (error) throw error;
    return data;
  },
);

// The signed-in user comes from the Clerk session, never from the input.
const requireSignedInUserId = async (): Promise<string> => {
  const userId = await getSignedInUserId();
  if (!userId) throw new AppError("UNAUTHORIZED");
  return userId;
};

// `send_buddy_request` raises with a stable key as the message (E05-T01).
const toSendBuddyRequestOutcome = (
  error: PostgrestError,
): SendBuddyRequestOutcome => {
  switch (error.message) {
    case "buddy_request_already_sent":
      return { status: "already_requested" };
    case "buddy_request_already_buddies":
      return { status: "already_buddies" };
    case "buddy_request_cooldown": {
      const allowedAt = cooldownEndSchema.safeParse(error.details);
      // Without a readable date it is an unexpected error (reported).
      if (!allowedAt.success) throw error;
      return { status: "cooldown", allowedAt: allowedAt.data };
    }
    case "buddy_request_to_self":
      throw new AppError("VALIDATION");
    case "buddy_request_target_not_found":
      throw new AppError("NOT_FOUND");
    case "not_signed_in":
      throw new AppError("UNAUTHORIZED");
    default:
      throw error;
  }
};
