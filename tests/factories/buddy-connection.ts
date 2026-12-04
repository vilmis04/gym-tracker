import type { Enums, Tables } from "@/types/database";

import { createServiceClient } from "../helpers/supabase-auth";

import type { TestUser } from "./user";

type BuddyConnectionOptions = {
  requester: Pick<TestUser, "id">;
  addressee: Pick<TestUser, "id">;
  status?: Enums<"buddy_connection_status">;
  /** When the request was answered; defaults to now for non-pending rows. */
  respondedAt?: Date;
  /** When the request was sent; defaults to now (E05-T03: list order). */
  createdAt?: Date;
};

/**
 * Inserts a `buddy_connections` row with the service role (RLS bypassed) to
 * arrange data, and returns it. Both users need a profile first
 * (`createProfile`). DB tests only.
 *
 * @example
 * await Promise.all([createProfile(alice), createProfile(bob)]);
 * await createBuddyConnection({ requester: alice, addressee: bob, status: "accepted" });
 */
export async function createBuddyConnection({
  requester,
  addressee,
  status = "pending",
  respondedAt,
  createdAt,
}: BuddyConnectionOptions): Promise<Tables<"buddy_connections">> {
  const isAnswered = status !== "pending";
  const { data, error } = await createServiceClient()
    .from("buddy_connections")
    .insert({
      requester_id: requester.id,
      addressee_id: addressee.id,
      status,
      created_at: createdAt?.toISOString(),
      responded_at: isAnswered
        ? (respondedAt ?? new Date()).toISOString()
        : null,
    })
    .select()
    .single();
  if (error) throw error;
  return data;
}
