/**
 * Live buddy notifications (E05-T06) against the local Supabase stack:
 * `subscribeToBuddyConnections()` as each user (a signed JWT, like the Clerk
 * token), changes made through the app's Server Actions with Clerk mocked,
 * and what `getBuddyNotification()` makes of the changes each user
 * receives. Checks the Realtime side of RLS: user C, who isn't part of the
 * connection, receives nothing, also not deletions.
 */
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  acceptBuddyRequest,
  cancelBuddyRequest,
  removeBuddy,
  sendBuddyRequest,
} from "@/features/buddies/actions";
import { getBuddyNotification } from "@/features/buddies/buddy-notifications";
import { readUserDisplayName } from "@/features/buddies/read-user-display-name";
import { subscribeToBuddyConnections } from "@/features/buddies/subscribe-to-buddy-connections";

import {
  createBuddyConnection,
  createUserWithProfile,
  type TestUser,
} from "../../factories";
import { createClientAs, signSupabaseJwt } from "../../helpers/supabase-auth";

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

// The acceptance criterion: the request shows within 3 seconds.
const DELIVERY_TIMEOUT_MS = 3000;
// How long to wait before concluding that nothing more arrives.
const QUIET_PERIOD_MS = 750;
const REALTIME_WARM_UP_ATTEMPTS = 5;
const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

const stopListeners: (() => Promise<void>)[] = [];

beforeEach(() => {
  vi.stubEnv(
    "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
    "pk_test_Z3ltLXRyYWNrZXIuY2xlcmsuYWNjb3VudHMuZGV2JA",
  );
});

afterEach(async () => {
  await Promise.all(stopListeners.splice(0).map((stop) => stop()));
});

const waitQuietPeriod = () =>
  new Promise((resolve) => setTimeout(resolve, QUIET_PERIOD_MS));

/**
 * Listens to `user`'s connections as the app does, once joined. Changes
 * committed just before joining can still arrive (Realtime reads the WAL a
 * moment later); `skipEarlierChanges()` waits for and drops them.
 */
const listenAs = async (user: TestUser) => {
  const client = await createClientAs(user);
  const changes: unknown[] = [];
  let reportJoined = () => {};
  const joined = new Promise<void>((resolve) => {
    reportJoined = resolve;
  });
  const unsubscribe = subscribeToBuddyConnections(client, {
    userId: user.id,
    onChange: (payload) => changes.push(payload),
    onSubscribed: () => reportJoined(),
  });
  stopListeners.push(async () => {
    unsubscribe();
    await client.realtime.disconnect();
  });
  await joined;
  return {
    changes,
    notifications: () =>
      changes.map((change) => getBuddyNotification(change, user.id)),
    skipEarlierChanges: async () => {
      await waitQuietPeriod();
      changes.splice(0);
    },
    waitForChanges: (count: number) =>
      vi.waitFor(() => expect(changes).toHaveLength(count), {
        timeout: DELIVERY_TIMEOUT_MS,
        interval: 25,
      }),
  };
};

describe("buddy connections over Realtime", () => {
  // Right after the stack (or its Realtime container) starts, the first
  // subscriptions receive nothing while Realtime sets up replication. The
  // 3 s checks below are about a running server, so this waits until a
  // fresh listener receives a change.
  beforeAll(
    async () => {
      for (
        let attempt = 1;
        attempt <= REALTIME_WARM_UP_ATTEMPTS;
        attempt += 1
      ) {
        const [requester, addressee] = await Promise.all([
          createUserWithProfile(),
          createUserWithProfile(),
        ]);
        const listener = await listenAs(addressee);
        await createBuddyConnection({ requester, addressee });
        const isReceived = await listener.waitForChanges(1).then(
          () => true,
          () => false,
        );
        await Promise.all(stopListeners.splice(0).map((stop) => stop()));
        if (isReceived) return;
      }
      throw new Error("Supabase Realtime delivers no changes");
    },
    REALTIME_WARM_UP_ATTEMPTS * (DELIVERY_TIMEOUT_MS + 2000),
  );

  it("tells B about A's request within 3 s; A is told nothing, C receives nothing", async () => {
    const [userA, userB, userC] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const [listenerA, listenerB, listenerC] = await Promise.all([
      listenAs(userA),
      listenAs(userB),
      listenAs(userC),
    ]);

    await signInAs(userA);
    const sentAt = Date.now();
    expect(await sendBuddyRequest({ userId: userB.id })).toMatchObject({
      ok: true,
    });

    await listenerB.waitForChanges(1);
    expect(Date.now() - sentAt).toBeLessThan(DELIVERY_TIMEOUT_MS);
    expect(listenerB.notifications()).toEqual([
      expect.objectContaining({
        type: "request_received",
        otherUserId: userA.id,
      }),
    ]);
    await listenerA.waitForChanges(1);
    expect(listenerA.notifications()).toEqual([null]);
    await waitQuietPeriod();
    expect(listenerC.changes).toEqual([]);
    // Each change arrives once, though there are two listeners per user.
    expect(listenerA.changes).toHaveLength(1);
    expect(listenerB.changes).toHaveLength(1);
  });

  it("tells A when B accepts; B (who accepted) is told nothing", async () => {
    const [userA, userB] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await createBuddyConnection({ requester: userA, addressee: userB });
    const [listenerA, listenerB] = await Promise.all([
      listenAs(userA),
      listenAs(userB),
    ]);
    await Promise.all([
      listenerA.skipEarlierChanges(),
      listenerB.skipEarlierChanges(),
    ]);

    await signInAs(userB);
    expect(await acceptBuddyRequest({ userId: userA.id })).toMatchObject({
      ok: true,
    });

    await Promise.all([
      listenerA.waitForChanges(1),
      listenerB.waitForChanges(1),
    ]);
    expect(listenerA.notifications()).toEqual([
      expect.objectContaining({
        type: "request_accepted",
        otherUserId: userB.id,
      }),
    ]);
    expect(listenerB.notifications()).toEqual([null]);
  });

  it("delivers a cancelled request and a removed buddy to both users only, with just the id", async () => {
    const [userA, userB, userC] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const [request, connection] = await Promise.all([
      createBuddyConnection({ requester: userA, addressee: userB }),
      createBuddyConnection({
        requester: userA,
        addressee: userC,
        status: "accepted",
      }),
    ]);
    const [listenerA, listenerB, listenerC] = await Promise.all([
      listenAs(userA),
      listenAs(userB),
      listenAs(userC),
    ]);
    await Promise.all(
      [listenerA, listenerB, listenerC].map((listener) =>
        listener.skipEarlierChanges(),
      ),
    );

    await signInAs(userA);
    await cancelBuddyRequest({ userId: userB.id });
    await signInAs(userC);
    await removeBuddy({ connectionId: connection.id });

    await Promise.all([
      listenerA.waitForChanges(2),
      listenerB.waitForChanges(1),
      listenerC.waitForChanges(1),
    ]);
    expect(listenerB.changes).toEqual([
      expect.objectContaining({
        eventType: "DELETE",
        old: { id: request.id },
      }),
    ]);
    expect(listenerC.changes).toEqual([
      expect.objectContaining({
        eventType: "DELETE",
        old: { id: connection.id },
      }),
    ]);
    expect(listenerA.notifications()).toEqual([null, null]);
    await waitQuietPeriod();
    // B doesn't receive the removal between A and C, C not the cancel.
    expect(listenerB.changes).toHaveLength(1);
    expect(listenerC.changes).toHaveLength(1);
  });

  it("tells B about A's request again once the decline's cooldown is over", async () => {
    const [userA, userB] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const declined = await createBuddyConnection({
      requester: userA,
      addressee: userB,
      status: "declined",
      respondedAt: new Date(Date.now() - 31 * DAY_MILLISECONDS),
    });
    const listenerB = await listenAs(userB);
    await listenerB.skipEarlierChanges();

    await signInAs(userA);
    expect(await sendBuddyRequest({ userId: userB.id })).toMatchObject({
      ok: true,
    });

    // The declined row is reused (an update), yet it is a new event.
    await listenerB.waitForChanges(1);
    const [notification] = listenerB.notifications();
    expect(notification).toMatchObject({
      type: "request_received",
      otherUserId: userA.id,
    });
    expect(notification?.key).not.toBe(
      `${declined.id}:pending:${declined.created_at}`,
    );
    expect(listenerB.changes).toEqual([
      expect.objectContaining({ eventType: "UPDATE" }),
    ]);
  });
});

describe("readUserDisplayName", () => {
  it("reads the name of someone with a request or buddy connection, null for strangers", async () => {
    const [userA, userB, userC] = await Promise.all([
      createUserWithProfile({ displayName: "Jonas Jonaitis" }),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await createBuddyConnection({ requester: userA, addressee: userB });
    const [clientOfB, clientOfC] = await Promise.all([
      createClientAs(userB),
      createClientAs(userC),
    ]);

    await expect(readUserDisplayName(clientOfB, userA.id)).resolves.toBe(
      "Jonas Jonaitis",
    );
    await expect(readUserDisplayName(clientOfC, userA.id)).resolves.toBeNull();
  });
});
