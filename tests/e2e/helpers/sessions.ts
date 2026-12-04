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
