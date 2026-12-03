/**
 * RLS and column privileges of `buddy_connections` (E05-T01): only the two
 * users of a connection see it; requests are inserted as the requester and
 * pending; only the addressee answers (pending → accepted | declined, which
 * sets `responded_at`); either side deletes, except that a declined request
 * is cleared only by the addressee (so the requester can't skip the 30-day
 * cooldown). One row per pair, no self-requests.
 */
import { describe, expect, it } from "vitest";

import {
  createBuddyConnection,
  createUserWithProfile,
  type TestUser,
} from "../../factories";
import {
  createAnonClient,
  createClientAs,
  createServiceClient,
} from "../../helpers/supabase-auth";

const readConnectionsAsService = async () => {
  const { data, error } = await createServiceClient()
    .from("buddy_connections")
    .select("*");
  if (error) throw error;
  return data;
};

describe("buddy_connections RLS", () => {
  it("shows a connection to both users and hides it from everyone else", async () => {
    const [alice, bob, carol] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const connection = await createBuddyConnection({
      requester: alice,
      addressee: bob,
    });
    const readConnectionsAs = async (user: TestUser) =>
      (await createClientAs(user)).from("buddy_connections").select("*");

    const [aliceView, bobView, carolView] = await Promise.all([
      readConnectionsAs(alice),
      readConnectionsAs(bob),
      readConnectionsAs(carol),
    ]);

    expect(aliceView.data).toEqual([connection]);
    expect(bobView.data).toEqual([connection]);
    expect(carolView.error).toBeNull();
    expect(carolView.data).toEqual([]);
  });

  it("stops user C from changing, deleting or creating a connection between A and B", async () => {
    const [alice, bob, carol] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const connection = await createBuddyConnection({
      requester: alice,
      addressee: bob,
    });
    const asCarol = await createClientAs(carol);

    const update = await asCarol
      .from("buddy_connections")
      .update({ status: "accepted" })
      .eq("id", connection.id)
      .select("id");
    const remove = await asCarol
      .from("buddy_connections")
      .delete()
      .eq("id", connection.id)
      .select("id");
    const insert = await asCarol
      .from("buddy_connections")
      .insert({ requester_id: bob.id, addressee_id: carol.id });

    expect(update.data).toEqual([]);
    expect(remove.data).toEqual([]);
    expect(insert.error?.code).toBe("42501");
    expect(await readConnectionsAsService()).toEqual([connection]);
  });

  it("lets a user send a pending request as the requester", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const asAlice = await createClientAs(alice);

    const { data, error } = await asAlice
      .from("buddy_connections")
      .insert({ addressee_id: bob.id })
      .select()
      .single();

    expect(error).toBeNull();
    expect(data).toMatchObject({
      requester_id: alice.id,
      addressee_id: bob.id,
      status: "pending",
      responded_at: null,
    });
  });

  it("rejects inserting an already accepted request or one with set timestamps", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const asAlice = await createClientAs(alice);

    const accepted = await asAlice
      .from("buddy_connections")
      .insert({ addressee_id: bob.id, status: "accepted" });
    const backdated = await asAlice.from("buddy_connections").insert({
      addressee_id: bob.id,
      created_at: "2020-01-01T00:00:00Z",
    });

    // 42501: the insert policy needs `pending`; created_at has no column grant.
    expect(accepted.error?.code).toBe("42501");
    expect(backdated.error?.code).toBe("42501");
    expect(await readConnectionsAsService()).toEqual([]);
  });

  it("rejects a request to yourself", async () => {
    const [alice] = await Promise.all([createUserWithProfile()]);
    const asAlice = await createClientAs(alice);

    const { error } = await asAlice
      .from("buddy_connections")
      .insert({ addressee_id: alice.id });

    // 23514 = check_violation (buddy_connections_not_self).
    expect(error?.code).toBe("23514");
  });

  it("rejects a second request for the same pair, in either direction", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await createBuddyConnection({ requester: alice, addressee: bob });
    const [asAlice, asBob] = await Promise.all([
      createClientAs(alice),
      createClientAs(bob),
    ]);

    const again = await asAlice
      .from("buddy_connections")
      .insert({ addressee_id: bob.id });
    const reverse = await asBob
      .from("buddy_connections")
      .insert({ addressee_id: alice.id });

    // 23505 = unique_violation (buddy_connections_pair_key).
    expect(again.error?.code).toBe("23505");
    expect(reverse.error?.code).toBe("23505");
    expect(await readConnectionsAsService()).toHaveLength(1);
  });

  it.each(["accepted", "declined"] as const)(
    "lets the addressee answer %s and records when",
    async (status) => {
      const [alice, bob] = await Promise.all([
        createUserWithProfile(),
        createUserWithProfile(),
      ]);
      const connection = await createBuddyConnection({
        requester: alice,
        addressee: bob,
      });
      const asBob = await createClientAs(bob);

      const { data, error } = await asBob
        .from("buddy_connections")
        .update({ status })
        .eq("id", connection.id)
        .select()
        .single();

      expect(error).toBeNull();
      expect(data?.status).toBe(status);
      expect(data?.responded_at).not.toBeNull();
      expect(
        new Date(data?.responded_at ?? 0).getTime(),
      ).toBeGreaterThanOrEqual(new Date(connection.created_at).getTime());
    },
  );

  it.each(["accepted", "declined"] as const)(
    "gives the requester an error when they try to answer %s themselves",
    async (status) => {
      const [alice, bob] = await Promise.all([
        createUserWithProfile(),
        createUserWithProfile(),
      ]);
      const connection = await createBuddyConnection({
        requester: alice,
        addressee: bob,
      });
      const asAlice = await createClientAs(alice);

      const { error } = await asAlice
        .from("buddy_connections")
        .update({ status })
        .eq("id", connection.id);

      // 42501: the new row fails the update policy's `with check`.
      expect(error?.code).toBe("42501");
      expect(await readConnectionsAsService()).toEqual([connection]);
    },
  );

  it("doesn't let the addressee change an answer or reopen a request", async () => {
    const [alice, bob, carol] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const accepted = await createBuddyConnection({
      requester: alice,
      addressee: bob,
      status: "accepted",
    });
    const pending = await createBuddyConnection({
      requester: carol,
      addressee: bob,
    });
    const asBob = await createClientAs(bob);

    const changeAnswer = await asBob
      .from("buddy_connections")
      .update({ status: "declined" })
      .eq("id", accepted.id)
      .select("id");
    const keepPending = await asBob
      .from("buddy_connections")
      .update({ status: "pending" })
      .eq("id", pending.id);

    expect(changeAnswer.data).toEqual([]);
    expect(keepPending.error?.code).toBe("42501");
    expect(await readConnectionsAsService()).toEqual(
      expect.arrayContaining([accepted, pending]),
    );
  });

  it("lets users change only the status column", async () => {
    const [alice, bob, carol] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const connection = await createBuddyConnection({
      requester: alice,
      addressee: bob,
    });
    const asBob = await createClientAs(bob);

    const changes = [
      { requester_id: carol.id },
      { addressee_id: carol.id },
      { responded_at: "2020-01-01T00:00:00Z" },
      { created_at: "2020-01-01T00:00:00Z" },
    ];
    for (const change of changes) {
      const { error } = await asBob
        .from("buddy_connections")
        .update(change)
        .eq("id", connection.id);
      expect(error?.code).toBe("42501");
    }
    expect(await readConnectionsAsService()).toEqual([connection]);
  });

  it("lets either user delete a pending request or remove a buddy", async () => {
    const [alice, bob, carol, dave] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const [cancelled, refused, removedByRequester, removedByAddressee] =
      await Promise.all([
        createBuddyConnection({ requester: alice, addressee: bob }),
        createBuddyConnection({ requester: carol, addressee: alice }),
        createBuddyConnection({
          requester: alice,
          addressee: dave,
          status: "accepted",
        }),
        createBuddyConnection({
          requester: bob,
          addressee: carol,
          status: "accepted",
        }),
      ]);
    const [asAlice, asCarol] = await Promise.all([
      createClientAs(alice),
      createClientAs(carol),
    ]);

    const results = await Promise.all([
      asAlice
        .from("buddy_connections")
        .delete()
        .eq("id", cancelled.id)
        .select("id"),
      asAlice
        .from("buddy_connections")
        .delete()
        .eq("id", refused.id)
        .select("id"),
      asAlice
        .from("buddy_connections")
        .delete()
        .eq("id", removedByRequester.id)
        .select("id"),
      asCarol
        .from("buddy_connections")
        .delete()
        .eq("id", removedByAddressee.id)
        .select("id"),
    ]);

    for (const { data, error } of results) {
      expect(error).toBeNull();
      expect(data).toHaveLength(1);
    }
    expect(await readConnectionsAsService()).toEqual([]);
  });

  it("lets only the addressee clear a declined request", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const declined = await createBuddyConnection({
      requester: alice,
      addressee: bob,
      status: "declined",
    });
    const [asAlice, asBob] = await Promise.all([
      createClientAs(alice),
      createClientAs(bob),
    ]);

    const byRequester = await asAlice
      .from("buddy_connections")
      .delete()
      .eq("id", declined.id)
      .select("id");
    expect(byRequester.data).toEqual([]);
    expect(await readConnectionsAsService()).toEqual([declined]);

    const byAddressee = await asBob
      .from("buddy_connections")
      .delete()
      .eq("id", declined.id)
      .select("id");
    expect(byAddressee.data).toHaveLength(1);
    expect(await readConnectionsAsService()).toEqual([]);
  });

  it("removes a user's connections when their profile is deleted", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await createBuddyConnection({
      requester: alice,
      addressee: bob,
      status: "accepted",
    });

    const { error } = await createServiceClient().rpc(
      "delete_profile_from_clerk",
      { incoming_id: alice.id },
    );

    expect(error).toBeNull();
    expect(await readConnectionsAsService()).toEqual([]);
  });

  it("gives signed-out (anon) requests nothing", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await createBuddyConnection({ requester: alice, addressee: bob });
    const anon = createAnonClient();

    const select = await anon.from("buddy_connections").select("id");
    const insert = await anon
      .from("buddy_connections")
      .insert({ requester_id: alice.id, addressee_id: bob.id });

    expect(select.error?.code).toBe("42501");
    expect(insert.error?.code).toBe("42501");
  });
});
