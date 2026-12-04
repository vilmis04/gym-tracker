import "server-only";

import { z } from "zod";

import { getSignedInUserId } from "@/lib/auth/get-signed-in-user-id";
import { createServerClient } from "@/lib/supabase/server";

import {
  buddyConnectionRowSchema,
  inviteCodeSchema,
  lastTrainedTogetherRowSchema,
  userSearchRowSchema,
} from "./schemas";

import type {
  BuddiesOverview,
  BuddyInvite,
  BuddyRequest,
  Buddy,
} from "./buddies.types";

/**
 * The signed-in user's pending requests (both directions) and buddies for
 * the Buddies page (E05-T03), in one read through RLS with both users'
 * profiles embedded. Requests come newest first; buddies unordered, since
 * `BuddyList` sorts them by the user's language (E05-T04). Declined rows are left out: a decline simply removes
 * the request from the requester's outgoing list (the reason isn't shown).
 * Each buddy's `lastTrainedTogetherAt` (E07-T02) comes from one more read
 * for all of them (`list_last_trained_together`), made at the same time.
 * Signed out or without Clerk keys: empty lists.
 *
 * The page re-renders with fresh data after every buddy action (they call
 * `refresh()`), so this is also how the lists "update" after a change.
 *
 * @throws {Error} When Supabase fails or a row has an unexpected shape.
 */
export async function getBuddiesOverview(): Promise<BuddiesOverview> {
  const userId = await getSignedInUserId();
  if (!userId) return EMPTY_OVERVIEW;

  const supabase = createServerClient();
  const [connections, lastTrainedTogether] = await Promise.all([
    supabase
      .from("buddy_connections")
      .select(
        `id, requester_id, addressee_id, status, created_at, responded_at,
      requester:profiles!buddy_connections_requester_id_fkey(id, display_name, avatar_url),
      addressee:profiles!buddy_connections_addressee_id_fkey(id, display_name, avatar_url)`,
      )
      // RLS already limits the rows to the user's; the filter uses the indexes.
      .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
      .in("status", ["pending", "accepted"])
      .order("created_at", { ascending: false }),
    supabase.rpc("list_last_trained_together"),
  ]);
  if (connections.error)
    throw new Error("Could not read buddies", { cause: connections.error });
  if (lastTrainedTogether.error)
    throw new Error("Could not read when you last trained together", {
      cause: lastTrainedTogether.error,
    });

  const rows = z.array(buddyConnectionRowSchema).parse(connections.data);
  const lastTrainedTogetherByUserId = new Map(
    z
      .array(lastTrainedTogetherRowSchema)
      .parse(lastTrainedTogether.data)
      .map((row) => [row.user_id, row.last_trained_together_at]),
  );
  const incomingRequests: BuddyRequest[] = [];
  const outgoingRequests: BuddyRequest[] = [];
  const buddies: Buddy[] = [];
  for (const row of rows) {
    const isRequester = row.requester_id === userId;
    const otherUser = isRequester ? row.addressee : row.requester;
    if (row.status === "accepted") {
      buddies.push({
        connectionId: row.id,
        user: otherUser,
        buddiesSince: row.responded_at,
        lastTrainedTogetherAt:
          lastTrainedTogetherByUserId.get(otherUser.id) ?? null,
      });
      continue;
    }
    const request = {
      connectionId: row.id,
      user: otherUser,
      sentAt: row.created_at,
    };
    if (isRequester) outgoingRequests.push(request);
    else incomingRequests.push(request);
  }

  return { incomingRequests, outgoingRequests, buddies };
}

/**
 * How many buddy requests wait for the signed-in user's answer, for Home's
 * pending row (E05-T03); 0 when signed out. Counted in the database, no
 * rows are transferred.
 *
 * @throws {Error} When Supabase fails.
 */
export async function countIncomingBuddyRequests(): Promise<number> {
  const userId = await getSignedInUserId();
  if (!userId) return 0;

  const { count, error } = await createServerClient()
    .from("buddy_connections")
    .select("id", { count: "exact", head: true })
    .eq("addressee_id", userId)
    .eq("status", "pending");
  if (error)
    throw new Error("Could not count buddy requests", { cause: error });
  return count ?? 0;
}

/**
 * How many buddies the signed-in user has (accepted connections, the
 * Buddies page's list), for Home's onboarding step "Add a gym buddy"
 * (E07-T07); 0 when signed out. Counted in the database.
 *
 * @throws {Error} When Supabase fails.
 */
export async function countBuddies(): Promise<number> {
  const userId = await getSignedInUserId();
  if (!userId) return 0;

  const { count, error } = await createServerClient()
    .from("buddy_connections")
    .select("id", { count: "exact", head: true })
    // RLS already limits the rows to the user's; the filter uses the indexes.
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
    .eq("status", "accepted");
  if (error) throw new Error("Could not count buddies", { cause: error });
  return count ?? 0;
}

/**
 * Who the invite link with `code` belongs to (E05-T05), for the invite page
 * `/{locale}/buddies/add/{code}`: the `find_user_by_invite_code` RPC
 * (strangers' profiles are hidden by RLS) returns their name, photo and
 * relation to the signed-in user, never the email. A malformed code is
 * `invalid` without asking the database, and so is an unknown or
 * regenerated one. Signed out it is `invalid` too, though the proxy sends
 * signed-out visitors to sign-in before the page renders.
 *
 * @throws {Error} When Supabase fails or the row has an unexpected shape.
 */
export async function getBuddyInvite(code: string): Promise<BuddyInvite> {
  const parsedCode = inviteCodeSchema.safeParse(code);
  if (!parsedCode.success) return INVALID_INVITE;
  const userId = await getSignedInUserId();
  if (!userId) return INVALID_INVITE;

  const { data, error } = await createServerClient()
    .rpc("find_user_by_invite_code", { code: parsedCode.data })
    .maybeSingle();
  if (error) throw new Error("Could not read the invite", { cause: error });
  if (!data) return INVALID_INVITE;

  const inviter = userSearchRowSchema.parse(data);
  if (inviter.id === userId) return { status: "own" };
  return { status: "found", inviter };
}

const INVALID_INVITE: BuddyInvite = { status: "invalid" };

const EMPTY_OVERVIEW: BuddiesOverview = {
  incomingRequests: [],
  outgoingRequests: [],
  buddies: [],
};
