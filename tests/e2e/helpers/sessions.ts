import { createServiceRoleClient, readUserIds } from "./buddies";

import type { TestUser } from "../../factories";

/**
 * Makes the two users buddies with the service role (E07-T02's specs need
 * a buddy to invite; the request flow itself is covered by buddies.spec.ts).
 * Both users need a profile, i.e. one signed-in page each.
 */
export async function connectAsBuddies(
  firstUser: Pick<TestUser, "email">,
  secondUser: Pick<TestUser, "email">,
): Promise<void> {
  const [firstUserId, secondUserId] = await readUserIdsInOrder([
    firstUser,
    secondUser,
  ]);
  const supabase = createServiceRoleClient();
  const { error: deleteError } = await supabase
    .from("buddy_connections")
    .delete()
    .in("requester_id", [firstUserId, secondUserId])
    .in("addressee_id", [firstUserId, secondUserId]);
  if (deleteError) throw deleteError;
  const { error } = await supabase.from("buddy_connections").insert({
    requester_id: firstUserId,
    addressee_id: secondUserId,
    status: "accepted",
    responded_at: new Date().toISOString(),
  });
  if (error) throw error;
}

/**
 * Deletes the sessions these users own (and with them every participant
 * row), with the service role: users can only cancel sessions, and the
 * shared e2e users would otherwise collect one per run.
 */
export async function deleteSessionsOwnedBy(
  users: readonly Pick<TestUser, "email">[],
): Promise<void> {
  const userIds = await readUserIds(users);
  const { error } = await createServiceRoleClient()
    .from("gym_sessions")
    .delete()
    .in("owner_id", userIds);
  if (error) throw error;
}

const readUserIdsInOrder = async (
  users: readonly [Pick<TestUser, "email">, Pick<TestUser, "email">],
): Promise<[string, string]> => {
  const [firstId, secondId] = await Promise.all(
    users.map(async (user) => (await readUserIds([user]))[0]),
  );
  if (!firstId || !secondId)
    throw new Error("Both e2e users need a profile (sign in once each).");
  return [firstId, secondId];
};

type SessionsToCreate = {
  owner: Pick<TestUser, "email">;
  /** Reached through the allowed transitions, as the trigger requires. */
  status: "planned" | "active" | "completed" | "cancelled";
  count?: number;
  title?: string;
  /** Invited (not yet answered) to every session. */
  invitee?: Pick<TestUser, "email">;
  /**
   * Backdates `completed_at` of completed sessions (E07-T06: 8 days ago is
   * locked, 6 days ago still editable).
   */
  completedAt?: Date;
};

const INITIAL_STATUS = {
  planned: "planned",
  active: "active",
  completed: "active",
  cancelled: "planned",
} as const;

/**
 * Creates `count` sessions owned by `owner` in `status` with the service
 * role (E07-T03's lists need finished sessions and invitations without
 * clicking through the whole flow), inviting `invitee` if given. Sessions
 * created together start at the same moment (one statement), so their
 * order relies on the id tie-breaker. Returns their ids.
 */
export async function createSessionsFor({
  owner,
  status,
  count = 1,
  title,
  invitee,
  completedAt,
}: SessionsToCreate): Promise<string[]> {
  const [[ownerId], [inviteeId]] = await Promise.all([
    readUserIds([owner]),
    invitee === undefined ? [] : readUserIds([invitee]),
  ]);
  if (!ownerId) throw new Error("The owner needs a profile (sign in once).");
  const supabase = createServiceRoleClient();
  const initialStatus = INITIAL_STATUS[status];
  const { data, error } = await supabase
    .from("gym_sessions")
    .insert(
      Array.from({ length: count }, () => ({
        owner_id: ownerId,
        status: initialStatus,
        title,
        scheduled_at: new Date(Date.now() + HOUR_MILLISECONDS).toISOString(),
      })),
    )
    .select("id");
  if (error) throw error;
  const ids = data.map((session) => session.id);
  if (status !== initialStatus) {
    const { error: updateError } = await supabase
      .from("gym_sessions")
      .update({ status })
      .in("id", ids);
    if (updateError) throw updateError;
  }
  if (completedAt !== undefined) {
    // A plain timestamp update doesn't go through the status transition.
    const { error: backdateError } = await supabase
      .from("gym_sessions")
      .update({ completed_at: completedAt.toISOString() })
      .in("id", ids);
    if (backdateError) throw backdateError;
  }
  if (inviteeId !== undefined) {
    const { error: inviteError } = await supabase
      .from("session_participants")
      .insert(
        ids.map((sessionId) => ({
          session_id: sessionId,
          user_id: inviteeId,
          invited_by: ownerId,
        })),
      );
    if (inviteError) throw inviteError;
  }
  return ids;
}

const HOUR_MILLISECONDS = 60 * 60 * 1000;
