/**
 * `send_buddy_request(target_user_id)` (E05-T01, used by E05-T02 / E05-T05):
 * sends a pending request, auto-accepts a request the target already sent,
 * and enforces the 30-day cooldown after a decline. `are_buddies(a, b)` is
 * true only for accepted connections, in both directions.
 */
import { describe, expect, it } from "vitest";

import {
  createBuddyConnection,
  createUser,
  createUserWithProfile,
} from "../../factories";
import { queryAsSuperuser } from "../../helpers/db";
import {
  createAnonClient,
  createClientAs,
  createServiceClient,
} from "../../helpers/supabase-auth";

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

const readConnectionsAsService = async () => {
  const { data, error } = await createServiceClient()
    .from("buddy_connections")
    .select("*");
  if (error) throw error;
  return data;
};

const daysAgo = (days: number) =>
  new Date(Date.now() - days * DAY_IN_MILLISECONDS);

describe("send_buddy_request", () => {
  it("sends a pending request", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const asAlice = await createClientAs(alice);

    const { data, error } = await asAlice.rpc("send_buddy_request", {
      target_user_id: bob.id,
    });

    expect(error).toBeNull();
    expect(data).toBe("pending_out");
    expect(await readConnectionsAsService()).toEqual([
      expect.objectContaining({
        requester_id: alice.id,
        addressee_id: bob.id,
        status: "pending",
        responded_at: null,
      }),
    ]);
  });

  it("rejects a request to yourself or to an unknown user", async () => {
    const [alice] = await Promise.all([createUserWithProfile()]);
    const asAlice = await createClientAs(alice);

    const toSelf = await asAlice.rpc("send_buddy_request", {
      target_user_id: alice.id,
    });
    const toUnknown = await asAlice.rpc("send_buddy_request", {
      target_user_id: createUser().id,
    });

    expect(toSelf.error).toMatchObject({
      code: "23514",
      message: "buddy_request_to_self",
    });
    expect(toUnknown.error).toMatchObject({
      code: "P0002",
      message: "buddy_request_target_not_found",
    });
    expect(await readConnectionsAsService()).toEqual([]);
  });

  it("rejects a second request and a request to a buddy", async () => {
    const [alice, bob, carol] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await Promise.all([
      createBuddyConnection({ requester: alice, addressee: bob }),
      createBuddyConnection({
        requester: carol,
        addressee: alice,
        status: "accepted",
      }),
    ]);
    const asAlice = await createClientAs(alice);

    const again = await asAlice.rpc("send_buddy_request", {
      target_user_id: bob.id,
    });
    const toBuddy = await asAlice.rpc("send_buddy_request", {
      target_user_id: carol.id,
    });

    expect(again.error).toMatchObject({
      code: "23505",
      message: "buddy_request_already_sent",
    });
    expect(toBuddy.error).toMatchObject({
      code: "23505",
      message: "buddy_request_already_buddies",
    });
  });

  it("makes both users buddies when the target already requested the caller", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const incoming = await createBuddyConnection({
      requester: bob,
      addressee: alice,
    });
    const asAlice = await createClientAs(alice);

    const { data, error } = await asAlice.rpc("send_buddy_request", {
      target_user_id: bob.id,
    });

    expect(error).toBeNull();
    expect(data).toBe("buddy");
    const [connection] = await readConnectionsAsService();
    expect(connection).toMatchObject({
      id: incoming.id,
      requester_id: bob.id,
      addressee_id: alice.id,
      status: "accepted",
    });
    expect(connection?.responded_at).not.toBeNull();
  });

  it("ends with one accepted connection when both users send at the same time", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const [asAlice, asBob] = await Promise.all([
      createClientAs(alice),
      createClientAs(bob),
    ]);

    const results = await Promise.all([
      asAlice.rpc("send_buddy_request", { target_user_id: bob.id }),
      asBob.rpc("send_buddy_request", { target_user_id: alice.id }),
    ]);

    expect(results.map(({ error }) => error)).toEqual([null, null]);
    expect(results.map(({ data }) => data).sort()).toEqual([
      "buddy",
      "pending_out",
    ]);
    expect(await readConnectionsAsService()).toEqual([
      expect.objectContaining({ status: "accepted" }),
    ]);
  });

  it("rejects a new request from the declined requester for 30 days", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const declined = await createBuddyConnection({
      requester: alice,
      addressee: bob,
      status: "declined",
      respondedAt: daysAgo(29),
    });
    const asAlice = await createClientAs(alice);

    const viaFunction = await asAlice.rpc("send_buddy_request", {
      target_user_id: bob.id,
    });
    const viaInsert = await asAlice
      .from("buddy_connections")
      .insert({ addressee_id: bob.id });

    expect(viaFunction.error).toMatchObject({
      code: "P0001",
      message: "buddy_request_cooldown",
    });
    // DETAIL: when it can be sent again (responded_at + 30 days, UTC).
    const availableAt = new Date(viaFunction.error?.details ?? "");
    expect(availableAt.getTime()).toBeCloseTo(
      new Date(declined.responded_at ?? 0).getTime() + 30 * DAY_IN_MILLISECONDS,
      -4,
    );
    expect(viaInsert.error?.code).toBe("23505");
    expect(await readConnectionsAsService()).toEqual([declined]);
  });

  it("sends the request again once 30 days have passed since the decline", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const declined = await createBuddyConnection({
      requester: alice,
      addressee: bob,
      status: "declined",
      respondedAt: daysAgo(31),
    });
    const asAlice = await createClientAs(alice);

    const { data, error } = await asAlice.rpc("send_buddy_request", {
      target_user_id: bob.id,
    });

    expect(error).toBeNull();
    expect(data).toBe("pending_out");
    const [connection] = await readConnectionsAsService();
    expect(connection).toMatchObject({
      id: declined.id,
      requester_id: alice.id,
      addressee_id: bob.id,
      status: "pending",
      responded_at: null,
    });
    expect(new Date(connection?.created_at ?? 0).getTime()).toBeGreaterThan(
      new Date(declined.created_at).getTime(),
    );
  });

  it("lets the user who declined send their own request right away", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await createBuddyConnection({
      requester: alice,
      addressee: bob,
      status: "declined",
    });
    const asBob = await createClientAs(bob);

    const { data, error } = await asBob.rpc("send_buddy_request", {
      target_user_id: alice.id,
    });

    expect(error).toBeNull();
    expect(data).toBe("pending_out");
    expect(await readConnectionsAsService()).toEqual([
      expect.objectContaining({
        requester_id: bob.id,
        addressee_id: alice.id,
        status: "pending",
        responded_at: null,
      }),
    ]);
  });

  it("is not available to signed-out (anon) requests", async () => {
    const [bob] = await Promise.all([createUserWithProfile()]);

    const { error } = await createAnonClient().rpc("send_buddy_request", {
      target_user_id: bob.id,
    });

    expect(error?.code).toBe("42501");
    expect(await readConnectionsAsService()).toEqual([]);
  });
});

describe("are_buddies", () => {
  it("is true only for accepted connections, in both directions", async () => {
    const [alice, bob, carol, dave, erin] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await Promise.all([
      createBuddyConnection({
        requester: alice,
        addressee: bob,
        status: "accepted",
      }),
      createBuddyConnection({ requester: alice, addressee: carol }),
      createBuddyConnection({
        requester: alice,
        addressee: dave,
        status: "declined",
      }),
    ]);
    const asAlice = await createClientAs(alice);
    const askAlice = async (otherId: string, isReversed: boolean) => {
      const { data, error } = await asAlice.rpc("are_buddies", {
        first_user_id: isReversed ? otherId : alice.id,
        second_user_id: isReversed ? alice.id : otherId,
      });
      if (error) throw error;
      return data;
    };

    for (const isReversed of [false, true]) {
      expect(await askAlice(bob.id, isReversed)).toBe(true);
      expect(await askAlice(carol.id, isReversed)).toBe(false);
      expect(await askAlice(dave.id, isReversed)).toBe(false);
      expect(await askAlice(erin.id, isReversed)).toBe(false);
    }
  });

  it("answers other users' pairs only to the server", async () => {
    const [alice, bob, carol] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await createBuddyConnection({
      requester: alice,
      addressee: bob,
      status: "accepted",
    });
    const pair = { first_user_id: alice.id, second_user_id: bob.id };

    const asCarol = await (
      await createClientAs(carol)
    ).rpc("are_buddies", pair);
    const asService = await createServiceClient().rpc("are_buddies", pair);
    const anon = await createAnonClient().rpc("are_buddies", pair);
    const [superuserAnswer] = await queryAsSuperuser<{ result: boolean }>(
      "select public.are_buddies($1, $2) as result",
      [bob.id, alice.id],
    );

    expect(asCarol.data).toBe(false);
    expect(asService.data).toBe(true);
    expect(superuserAnswer?.result).toBe(true);
    expect(anon.error?.code).toBe("42501");
  });
});
