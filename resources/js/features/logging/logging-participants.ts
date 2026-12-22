import type { BuddyUser } from "@/features/buddies/buddies.types";
import type { SessionParticipant } from "@/features/sessions/sessions.types";

/**
 * Who logs in a session (E08-T04): its accepted participants (D2: any of
 * them logs for any of them), the signed-in user first, the others in the
 * session's order (the owner first).
 */
export function orderLoggingParticipants(
  participants: readonly SessionParticipant[],
  currentUserId: string | undefined,
): readonly BuddyUser[] {
  const members = participants
    .filter(({ inviteStatus }) => inviteStatus === "accepted")
    .map(({ user }) => user);
  const currentUser = members.find(({ id }) => id === currentUserId);
  if (currentUser === undefined) return members;
  return [currentUser, ...members.filter(({ id }) => id !== currentUserId)];
}
