import { buddyConnectionChangeSchema } from "./schemas";

import type { BuddyNotification } from "./buddies.types";

/**
 * What a realtime change of `buddy_connections` (E05-T06) should tell the
 * signed-in user, or `null` when nothing: a new pending request addressed
 * to them, or their own request accepted. The user's own actions (sending,
 * accepting, declining, cancelling), declines of their requests, removals
 * and changes that don't parse tell them nothing; the page still refreshes
 * for every change.
 *
 * Only the new row is read, not the old one: a pending row addressed to the
 * user is always a new request (an insert, or a request again after a
 * decline), and an accepted row only ever arrives once it was accepted.
 */
export function getBuddyNotification(
  payload: unknown,
  currentUserId: string,
): BuddyNotification | null {
  const change = buddyConnectionChangeSchema.safeParse(payload);
  if (!change.success || change.data.eventType === "DELETE") return null;

  const connection = change.data.new;
  if (
    connection.status === "pending" &&
    connection.addressee_id === currentUserId
  ) {
    return {
      type: "request_received",
      otherUserId: connection.requester_id,
      key: `${connection.id}:pending:${connection.created_at}`,
    };
  }
  if (
    connection.status === "accepted" &&
    connection.requester_id === currentUserId
  ) {
    return {
      type: "request_accepted",
      otherUserId: connection.addressee_id,
      key: `${connection.id}:accepted:${connection.responded_at}`,
    };
  }
  return null;
}
