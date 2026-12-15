import { buddyConnectionChangeSchema } from "./schemas";

import type { BuddyNotification } from "./buddies.types";

/**
 * What a `BuddyConnectionChanged` broadcast should tell the signed-in user,
 * or `null` when nothing: a new pending request addressed to them, or their
 * own request accepted. The user's own actions (sending, accepting,
 * declining, cancelling), declines of their requests, removals and payloads
 * that don't parse tell them nothing; the page still reloads for every
 * change.
 *
 * A pending row addressed to the user is always a new request (a first one,
 * or a request again after a decline), and an accepted row is only
 * broadcast once it was accepted.
 */
export function getBuddyNotification(
  payload: unknown,
  currentUserId: string,
): BuddyNotification | null {
  const change = buddyConnectionChangeSchema.safeParse(payload);
  if (!change.success || change.data.deleted) return null;

  const connection = change.data;
  if (
    connection.status === "pending" &&
    connection.addresseeId === currentUserId
  ) {
    return {
      type: "request_received",
      otherUserName: connection.requesterName,
      key: `${connection.connectionId}:pending:${connection.createdAt}`,
    };
  }
  if (
    connection.status === "accepted" &&
    connection.requesterId === currentUserId
  ) {
    return {
      type: "request_accepted",
      otherUserName: connection.addresseeName,
      key: `${connection.connectionId}:accepted:${connection.respondedAt}`,
    };
  }
  return null;
}
