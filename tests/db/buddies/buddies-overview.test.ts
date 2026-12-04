/**
 * The Buddies page and Home reads (E05-T03) against local Supabase, with
 * Clerk mocked: `getBuddiesOverview()` (incoming / outgoing requests and
 * buddies, with the other user's profile) and `countIncomingBuddyRequests()`,
 * and how answering or cancelling a request, or removing a buddy (E05-T04),
 * changes them for both users.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  acceptBuddyRequest,
  cancelBuddyRequest,
  declineBuddyRequest,
  removeBuddy,
  sendBuddyRequest,
} from "@/features/buddies/actions";
import {
  countIncomingBuddyRequests,
  getBuddiesOverview,
} from "@/features/buddies/queries";

import {
  createBuddyConnection,
  createProfile,
  createUser,
  createUserWithProfile,
  type TestUser,
} from "../../factories";
import { signSupabaseJwt } from "../../helpers/supabase-auth";

const clerkServer = vi.hoisted(
  (): { userId: string | null; token: string | null } => ({
    userId: null,
    token: null,
  }),
);

vi.mock("@clerk/nextjs/server", () => ({
  auth: vi.fn(async () => ({
    userId: clerkServer.userId,
    getToken: async () => clerkServer.token,
  })),
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
// Only works inside a real Server Action request.
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const signInAs = async (user: TestUser) => {
  clerkServer.userId = user.id;
  clerkServer.token = await signSupabaseJwt(user);
};

const HOUR_MILLISECONDS = 60 * 60 * 1000;

const hoursAgo = (hours: number) =>
  new Date(Date.now() - hours * HOUR_MILLISECONDS);

/**
 * Ids of the other users in each list, as `user` sees them. Buddies come in
 * no particular order (`BuddyList` sorts them), so they are sorted here.
 */
const readListsAs = async (user: TestUser) => {
  await signInAs(user);
  const { incomingRequests, outgoingRequests, buddies } =
    await getBuddiesOverview();
  return {
    incoming: incomingRequests.map((request) => request.user.id),
    outgoing: outgoingRequests.map((request) => request.user.id),
    buddies: buddies.map((buddy) => buddy.user.id).sort(),
  };
};

beforeEach(() => {
  vi.stubEnv(
    "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
    "pk_test_Z3ltLXRyYWNrZXIuY2xlcmsuYWNjb3VudHMuZGV2JA",
  );
});

describe("getBuddiesOverview", () => {
  it("splits the user's connections into incoming, outgoing (newest first) and buddies", async () => {
    const [alice, bob, carol, dana, erik, frank] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await Promise.all([
      createBuddyConnection({
        requester: bob,
        addressee: alice,
        createdAt: hoursAgo(3),
      }),
      createBuddyConnection({
        requester: carol,
        addressee: alice,
        createdAt: hoursAgo(1),
      }),
      createBuddyConnection({ requester: alice, addressee: dana }),
      createBuddyConnection({
        requester: alice,
        addressee: erik,
        status: "accepted",
        respondedAt: hoursAgo(5),
      }),
      createBuddyConnection({
        requester: frank,
        addressee: alice,
        status: "accepted",
        respondedAt: hoursAgo(2),
      }),
    ]);

    expect(await readListsAs(alice)).toEqual({
      incoming: [carol.id, bob.id],
      outgoing: [dana.id],
      buddies: [frank.id, erik.id].sort(),
    });
  });

  it("returns the other user's name and photo and the dates", async () => {
    const alice = await createUserWithProfile();
    const tomas = createUser({ displayName: "Tomas Žukauskas" });
    await createProfile(tomas, {
      avatar_url: "https://img.clerk.com/tomas.png",
    });
    const connection = await createBuddyConnection({
      requester: tomas,
      addressee: alice,
    });
    await signInAs(alice);

    const overview = await getBuddiesOverview();

    expect(overview.incomingRequests).toEqual([
      {
        connectionId: connection.id,
        user: {
          id: tomas.id,
          displayName: "Tomas Žukauskas",
          avatarUrl: "https://img.clerk.com/tomas.png",
        },
        sentAt: connection.created_at,
      },
    ]);
  });

  it("leaves out declined requests for both users and other people's connections", async () => {
    const [alice, bob, carol] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await Promise.all([
      createBuddyConnection({
        requester: alice,
        addressee: bob,
        status: "declined",
      }),
      createBuddyConnection({ requester: bob, addressee: carol }),
    ]);

    const noLists = { incoming: [], outgoing: [], buddies: [] };
    expect(await readListsAs(alice)).toEqual(noLists);
    expect(await readListsAs(bob)).toEqual({
      ...noLists,
      outgoing: [carol.id],
    });
  });

  it("is empty when signed out", async () => {
    clerkServer.userId = null;

    await expect(getBuddiesOverview()).resolves.toEqual({
      incomingRequests: [],
      outgoingRequests: [],
      buddies: [],
    });
  });
});

describe("countIncomingBuddyRequests", () => {
  it("counts pending requests to the user only", async () => {
    const [alice, bob, carol, dana, erik] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await Promise.all([
      createBuddyConnection({ requester: bob, addressee: alice }),
      createBuddyConnection({ requester: carol, addressee: alice }),
      createBuddyConnection({ requester: alice, addressee: dana }),
      createBuddyConnection({
        requester: erik,
        addressee: alice,
        status: "accepted",
      }),
    ]);

    await signInAs(alice);
    expect(await countIncomingBuddyRequests()).toBe(2);
    await signInAs(dana);
    expect(await countIncomingBuddyRequests()).toBe(1);
    await signInAs(bob);
    expect(await countIncomingBuddyRequests()).toBe(0);
    clerkServer.userId = null;
    expect(await countIncomingBuddyRequests()).toBe(0);
  });
});

describe("answering, cancelling and removing, as both users see it", () => {
  it("accepting makes them buddies on both sides and lowers the count", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await createBuddyConnection({ requester: bob, addressee: alice });
    await signInAs(alice);

    await acceptBuddyRequest({ userId: bob.id });

    expect(await countIncomingBuddyRequests()).toBe(0);
    expect(await readListsAs(alice)).toEqual({
      incoming: [],
      outgoing: [],
      buddies: [bob.id],
    });
    expect(await readListsAs(bob)).toEqual({
      incoming: [],
      outgoing: [],
      buddies: [alice.id],
    });
  });

  it("declining removes the request from the requester's outgoing list too", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await createBuddyConnection({ requester: bob, addressee: alice });
    await signInAs(alice);

    await declineBuddyRequest({ userId: bob.id });

    const noLists = { incoming: [], outgoing: [], buddies: [] };
    expect(await readListsAs(alice)).toEqual(noLists);
    expect(await readListsAs(bob)).toEqual(noLists);
  });

  it("cancelling removes the request for both users", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await createBuddyConnection({ requester: alice, addressee: bob });
    expect(await readListsAs(bob)).toMatchObject({ incoming: [alice.id] });

    await signInAs(alice);
    await cancelBuddyRequest({ userId: bob.id });

    const noLists = { incoming: [], outgoing: [], buddies: [] };
    expect(await readListsAs(alice)).toEqual(noLists);
    expect(await readListsAs(bob)).toEqual(noLists);
  });

  it("removing a buddy takes them off both users' lists, from either side", async () => {
    const [alice, bob, carol] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const [aliceAndBob, carolAndAlice] = await Promise.all([
      createBuddyConnection({
        requester: alice,
        addressee: bob,
        status: "accepted",
      }),
      createBuddyConnection({
        requester: carol,
        addressee: alice,
        status: "accepted",
      }),
    ]);

    // Bob, the addressee, removes Alice.
    await signInAs(bob);
    await expect(
      removeBuddy({ connectionId: aliceAndBob.id }),
    ).resolves.toEqual({ ok: true, data: undefined });
    // Alice, the addressee here, removes Carol.
    await signInAs(alice);
    await removeBuddy({ connectionId: carolAndAlice.id });

    const noLists = { incoming: [], outgoing: [], buddies: [] };
    expect(await readListsAs(alice)).toEqual(noLists);
    expect(await readListsAs(bob)).toEqual(noLists);
    expect(await readListsAs(carol)).toEqual(noLists);
  });

  it("removing again succeeds without changing anything", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const connection = await createBuddyConnection({
      requester: alice,
      addressee: bob,
      status: "accepted",
    });
    await signInAs(bob);
    await removeBuddy({ connectionId: connection.id });

    // e.g. Alice removed Bob at the same time.
    await signInAs(alice);
    await expect(removeBuddy({ connectionId: connection.id })).resolves.toEqual(
      { ok: true, data: undefined },
    );
  });

  it("removing touches only an accepted connection of the user's own", async () => {
    const [alice, bob, carol, dana] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const [pending, othersBuddies] = await Promise.all([
      createBuddyConnection({ requester: alice, addressee: bob }),
      createBuddyConnection({
        requester: carol,
        addressee: dana,
        status: "accepted",
      }),
    ]);
    await signInAs(alice);

    await removeBuddy({ connectionId: pending.id });
    await removeBuddy({ connectionId: othersBuddies.id });

    expect(await readListsAs(alice)).toMatchObject({ outgoing: [bob.id] });
    expect(await readListsAs(carol)).toMatchObject({ buddies: [dana.id] });
  });

  it("a removed buddy can be asked again at once", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const connection = await createBuddyConnection({
      requester: alice,
      addressee: bob,
      status: "accepted",
    });
    await signInAs(bob);
    await removeBuddy({ connectionId: connection.id });

    await signInAs(alice);
    await expect(sendBuddyRequest({ userId: bob.id })).resolves.toEqual({
      ok: true,
      data: { status: "requested" },
    });
    expect(await readListsAs(bob)).toMatchObject({ incoming: [alice.id] });
  });
});
