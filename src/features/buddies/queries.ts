import "server-only";

import { z } from "zod";

import { getSignedInUserId } from "@/lib/auth/get-signed-in-user-id";
import { createServerClient } from "@/lib/supabase/server";

import { buddyConnectionRowSchema } from "./schemas";

import type { BuddiesOverview, BuddyRequest, Buddy } from "./buddies.types";

/**
 * The signed-in user's pending requests (both directions) and buddies for
 * the Buddies page (E05-T03), in one read through RLS with both users'
 * profiles embedded. Requests come newest first; buddies unordered, since
 * `BuddyList` sorts them by the user's language (E05-T04). Declined rows are left out: a decline simply removes
 * the request from the requester's outgoing list (the reason isn't shown).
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

  const { data, error } = await createServerClient()
    .from("buddy_connections")
    .select(
      `id, requester_id, addressee_id, status, created_at, responded_at,
      requester:profiles!buddy_connections_requester_id_fkey(id, display_name, avatar_url),
      addressee:profiles!buddy_connections_addressee_id_fkey(id, display_name, avatar_url)`,
    )
    // RLS already limits the rows to the user's; the filter uses the indexes.
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
    .in("status", ["pending", "accepted"])
    .order("created_at", { ascending: false });
  if (error) throw new Error("Could not read buddies", { cause: error });

  const rows = z.array(buddyConnectionRowSchema).parse(data);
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
        // Gym sessions don't exist yet: E07 fills this in (see the E07-T01 /
        // E07-T02 notes in docs/epics/E07-gym-sessions.md).
        lastTrainedTogetherAt: null,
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

const EMPTY_OVERVIEW: BuddiesOverview = {
  incomingRequests: [],
  outgoingRequests: [],
  buddies: [],
};
