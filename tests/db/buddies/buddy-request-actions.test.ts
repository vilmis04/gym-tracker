/**
 * The Add-buddy sheet's data layer (E05-T02) against local Supabase, with
 * Clerk mocked: `searchUsers()` (the browser's `search_users` call, rows
 * parsed with zod) and the Server Actions `sendBuddyRequest()`,
 * `acceptBuddyRequest()`, `declineBuddyRequest()` (E05-T03) and
 * `cancelBuddyRequest()` acting through RLS as the signed-in user.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  acceptBuddyRequest,
  cancelBuddyRequest,
  declineBuddyRequest,
  sendBuddyRequest,
} from "@/features/buddies/actions";
import { searchUsers } from "@/features/buddies/search-users";

import {
  createBuddyConnection,
  createProfile,
  createUser,
  createUserWithProfile,
  type TestUser,
} from "../../factories";
import {
  createClientAs,
  createServiceClient,
  signSupabaseJwt,
} from "../../helpers/supabase-auth";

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

const readConnections = async () => {
  const { data, error } = await createServiceClient()
    .from("buddy_connections")
    .select("requester_id, addressee_id, status");
  if (error) throw error;
  return data;
};

const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

beforeEach(() => {
  vi.stubEnv(
    "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
    "pk_test_Z3ltLXRyYWNrZXIuY2xlcmsuYWNjb3VudHMuZGV2JA",
  );
});

describe("searchUsers", () => {
  it("finds a full email, not a partial one, and name prefixes of 3+ letters", async () => {
    const alice = createUser();
    const tomas = createUser({ displayName: "Tomas Žukauskas" });
    await Promise.all([createProfile(alice), createProfile(tomas)]);
    const client = await createClientAs(alice);
    const tomasResult = {
      id: tomas.id,
      displayName: "Tomas Žukauskas",
      avatarUrl: null,
      relation: "none",
    };

    expect(await searchUsers(client, tomas.email)).toEqual([tomasResult]);
    expect(await searchUsers(client, tomas.email.slice(0, -1))).toEqual([]);
    expect(await searchUsers(client, "tom")).toEqual([tomasResult]);
    expect(await searchUsers(client, "zuk")).toEqual([tomasResult]);
  });

  it("returns the relation and the photo", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const carol = createUser();
    await createProfile(carol, {
      avatar_url: "https://img.clerk.com/carol.png",
    });
    await createBuddyConnection({ requester: bob, addressee: alice });
    const client = await createClientAs(alice);

    expect(await searchUsers(client, bob.email)).toMatchObject([
      { id: bob.id, relation: "pending_in" },
    ]);
    expect(await searchUsers(client, carol.email)).toMatchObject([
      { avatarUrl: "https://img.clerk.com/carol.png", relation: "none" },
    ]);
  });
});

describe("sendBuddyRequest", () => {
  it("sends a request, and sending again says it was already sent", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await signInAs(alice);

    await expect(sendBuddyRequest({ userId: bob.id })).resolves.toEqual({
      ok: true,
      data: { status: "requested" },
    });
    await expect(sendBuddyRequest({ userId: bob.id })).resolves.toEqual({
      ok: true,
      data: { status: "already_requested" },
    });
    expect(await readConnections()).toEqual([
      { requester_id: alice.id, addressee_id: bob.id, status: "pending" },
    ]);
  });

  it("makes you buddies at once when they had already asked you", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await createBuddyConnection({ requester: bob, addressee: alice });
    await signInAs(alice);

    await expect(sendBuddyRequest({ userId: bob.id })).resolves.toEqual({
      ok: true,
      data: { status: "became_buddies" },
    });
    expect(await readConnections()).toEqual([
      { requester_id: bob.id, addressee_id: alice.id, status: "accepted" },
    ]);
    await expect(sendBuddyRequest({ userId: bob.id })).resolves.toEqual({
      ok: true,
      data: { status: "already_buddies" },
    });
  });

  it("says when a declined request can be sent again", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const respondedAt = new Date(Date.now() - 10 * DAY_MILLISECONDS);
    await createBuddyConnection({
      requester: alice,
      addressee: bob,
      status: "declined",
      respondedAt,
    });
    await signInAs(alice);

    const result = await sendBuddyRequest({ userId: bob.id });

    expect(result).toEqual({
      ok: true,
      data: { status: "cooldown", allowedAt: expect.any(String) },
    });
    const allowedAt =
      result.ok && "allowedAt" in result.data
        ? new Date(result.data.allowedAt).getTime()
        : 0;
    // The DETAIL is rounded down to whole seconds.
    expect(
      Math.abs(allowedAt - (respondedAt.getTime() + 30 * DAY_MILLISECONDS)),
    ).toBeLessThan(1000);
  });

  it("rejects yourself, unknown users and signed-out callers", async () => {
    const [alice] = await Promise.all([createUserWithProfile()]);
    await signInAs(alice);

    await expect(sendBuddyRequest({ userId: alice.id })).resolves.toEqual({
      ok: false,
      error: "VALIDATION",
    });
    await expect(
      sendBuddyRequest({ userId: "user_doesnotexist" }),
    ).resolves.toEqual({ ok: false, error: "NOT_FOUND" });

    clerkServer.userId = null;
    await expect(sendBuddyRequest({ userId: alice.id })).resolves.toEqual({
      ok: false,
      error: "UNAUTHORIZED",
    });
    expect(await readConnections()).toEqual([]);
  });
});

describe("acceptBuddyRequest", () => {
  it("accepts a pending request sent to you", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await createBuddyConnection({ requester: bob, addressee: alice });
    await signInAs(alice);

    await expect(acceptBuddyRequest({ userId: bob.id })).resolves.toEqual({
      ok: true,
      data: undefined,
    });
    expect(await readConnections()).toEqual([
      { requester_id: bob.id, addressee_id: alice.id, status: "accepted" },
    ]);
  });

  it("is NOT_FOUND for your own request, a cancelled one or one already answered", async () => {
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
        status: "declined",
      }),
    ]);
    await signInAs(alice);

    for (const userId of [bob.id, carol.id, "user_doesnotexist"]) {
      await expect(acceptBuddyRequest({ userId })).resolves.toEqual({
        ok: false,
        error: "NOT_FOUND",
      });
    }
    expect(await readConnections()).toEqual(
      expect.arrayContaining([
        { requester_id: alice.id, addressee_id: bob.id, status: "pending" },
        { requester_id: carol.id, addressee_id: alice.id, status: "declined" },
      ]),
    );
  });
});

describe("declineBuddyRequest", () => {
  it("declines a pending request sent to you, keeping the row for the cooldown", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await createBuddyConnection({ requester: bob, addressee: alice });
    await signInAs(alice);

    await expect(declineBuddyRequest({ userId: bob.id })).resolves.toEqual({
      ok: true,
      data: undefined,
    });
    expect(await readConnections()).toEqual([
      { requester_id: bob.id, addressee_id: alice.id, status: "declined" },
    ]);
  });

  it("is NOT_FOUND for your own request, a cancelled one or one already answered", async () => {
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
    await signInAs(alice);

    for (const userId of [bob.id, carol.id, "user_doesnotexist"]) {
      await expect(declineBuddyRequest({ userId })).resolves.toEqual({
        ok: false,
        error: "NOT_FOUND",
      });
    }
    expect(await readConnections()).toEqual(
      expect.arrayContaining([
        { requester_id: alice.id, addressee_id: bob.id, status: "pending" },
        { requester_id: carol.id, addressee_id: alice.id, status: "accepted" },
      ]),
    );
  });
});

describe("cancelBuddyRequest", () => {
  it("deletes your pending request", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await createBuddyConnection({ requester: alice, addressee: bob });
    await signInAs(alice);

    await expect(cancelBuddyRequest({ userId: bob.id })).resolves.toEqual({
      ok: true,
      data: undefined,
    });
    expect(await readConnections()).toEqual([]);
  });

  it("is NOT_FOUND for their request to you or an accepted connection", async () => {
    const [alice, bob, carol] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await Promise.all([
      createBuddyConnection({ requester: bob, addressee: alice }),
      createBuddyConnection({
        requester: alice,
        addressee: carol,
        status: "accepted",
      }),
    ]);
    await signInAs(alice);

    for (const userId of [bob.id, carol.id]) {
      await expect(cancelBuddyRequest({ userId })).resolves.toEqual({
        ok: false,
        error: "NOT_FOUND",
      });
    }
    expect(await readConnections()).toHaveLength(2);
  });
});
