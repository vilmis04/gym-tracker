import type { Enums, Tables, TablesInsert } from "@/types/database";

import { createServiceClient } from "../helpers/supabase-auth";

import type { TestUser } from "./user";

type GymSessionOptions = {
  owner: Pick<TestUser, "id">;
  /**
   * Reached through the allowed transitions (planned → cancelled,
   * active → completed), as the trigger only creates planned / active rows.
   */
  status?: Enums<"gym_session_status">;
  /** Backdates `completed_at` of a completed session (edit window tests). */
  completedAt?: Date;
  overrides?: Partial<
    Pick<TablesInsert<"gym_sessions">, "title" | "scheduled_at" | "location">
  >;
};

/** A `gym_sessions` row as `select()` returns it (computed fields aren't in `*`). */
type GymSessionRow = Omit<Tables<"gym_sessions">, "is_session_editable">;

type SessionParticipantOptions = {
  session: Pick<Tables<"gym_sessions">, "id" | "owner_id">;
  user: Pick<TestUser, "id">;
  inviteStatus?: Enums<"session_invite_status">;
};

const INITIAL_STATUS_BY_STATUS: Record<
  Enums<"gym_session_status">,
  Enums<"gym_session_status">
> = {
  planned: "planned",
  active: "active",
  completed: "active",
  cancelled: "planned",
};

/**
 * Inserts a `gym_sessions` row with the service role (RLS bypassed) to
 * arrange data, moves it to `status` and returns it; the owner's participant
 * row is added by the database. The owner needs a profile first. DB tests
 * only.
 *
 * @example
 * const session = await createGymSession({ owner: alice, status: "completed" });
 */
export async function createGymSession({
  owner,
  status = "planned",
  completedAt,
  overrides = {},
}: GymSessionOptions): Promise<GymSessionRow> {
  const client = createServiceClient();
  const initialStatus = INITIAL_STATUS_BY_STATUS[status];
  const { data: created, error } = await client
    .from("gym_sessions")
    .insert({ owner_id: owner.id, status: initialStatus, ...overrides })
    .select()
    .single();
  if (error) throw error;
  if (status === initialStatus && !completedAt) return created;

  const { data: updated, error: updateError } = await client
    .from("gym_sessions")
    .update({ status })
    .eq("id", created.id)
    .select()
    .single();
  if (updateError) throw updateError;
  if (!completedAt) return updated;

  // A plain timestamp update doesn't go through the status transition.
  const { data: backdated, error: backdateError } = await client
    .from("gym_sessions")
    .update({ completed_at: completedAt.toISOString() })
    .eq("id", created.id)
    .select()
    .single();
  if (backdateError) throw backdateError;
  return backdated;
}

/**
 * Inserts a `session_participants` row for `user`, invited by the session's
 * owner, with the service role (no buddy check), and returns it. Non-invited
 * statuses get `responded_at` now. DB tests only.
 *
 * @example
 * await addSessionParticipant({ session, user: bob, inviteStatus: "accepted" });
 */
export async function addSessionParticipant({
  session,
  user,
  inviteStatus = "invited",
}: SessionParticipantOptions): Promise<Tables<"session_participants">> {
  const isAnswered = inviteStatus !== "invited";
  const { data, error } = await createServiceClient()
    .from("session_participants")
    .insert({
      session_id: session.id,
      user_id: user.id,
      invited_by: session.owner_id,
      invite_status: inviteStatus,
      responded_at: isAnswered ? new Date().toISOString() : null,
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}
