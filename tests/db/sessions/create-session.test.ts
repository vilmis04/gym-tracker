/**
 * The New session form's data layer (E07-T02) against local Supabase, with
 * Clerk mocked: `createSession()` (the `create_gym_session` RPC, through
 * RLS as the signed-in user), the form's reads `getActiveSession()` and
 * `listRecentLocations()`, the session page's `getSession()`, and the
 * buddy list's `lastTrainedTogetherAt` (`list_last_trained_together`).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getBuddiesOverview } from "@/features/buddies/queries";
import { createSession } from "@/features/sessions/actions";
import {
  getActiveSession,
  getSession,
  listRecentLocations,
} from "@/features/sessions/queries";

import {
  addSessionParticipant,
  createBuddyConnection,
  createGymSession,
  createUserWithProfile,
  type TestUser,
} from "../../factories";
import {
  createAnonClient,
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

const signOut = () => {
  clerkServer.userId = null;
  clerkServer.token = null;
};

const HOUR_MILLISECONDS = 60 * 60 * 1000;

const hoursFromNow = (hours: number) =>
  new Date(Date.now() + hours * HOUR_MILLISECONDS);

const createBuddies = (first: TestUser, second: TestUser) =>
  createBuddyConnection({
    requester: first,
    addressee: second,
    status: "accepted",
    respondedAt: hoursFromNow(-24),
  });

/** Sessions owned by `user`, read with the service role (RLS bypassed). */
const readOwnedSessions = async (user: TestUser) => {
  const { data, error } = await createServiceClient()
    .from("gym_sessions")
    .select("*, session_participants(user_id, role, invite_status)")
    .eq("owner_id", user.id);
  if (error) throw error;
  return data;
};

/** Moves a session's start back in time (service role; no status change). */
const setStartedAt = async (sessionId: string, startedAt: Date) => {
  const { error } = await createServiceClient()
    .from("gym_sessions")
    .update({ started_at: startedAt.toISOString() })
    .eq("id", sessionId);
  if (error) throw error;
};

beforeEach(() => {
  signOut();
  vi.stubEnv(
    "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
    "pk_test_Z3ltLXRyYWNrZXIuY2xlcmsuYWNjb3VudHMuZGV2JA",
  );
});

describe("createSession", () => {
  it("Start now with all defaults: an active solo session, owner only, default title", async () => {
    const alice = await createUserWithProfile();
    await signInAs(alice);

    const result = await createSession({ status: "active" });

    expect(result.ok).toBe(true);
    const [session, ...others] = await readOwnedSessions(alice);
    expect(others).toEqual([]);
    expect(result).toEqual({ ok: true, data: { sessionId: session?.id } });
    expect(session).toMatchObject({
      status: "active",
      title: null,
      location: null,
      session_participants: [
        { user_id: alice.id, role: "owner", invite_status: "accepted" },
      ],
    });
    expect(session?.started_at).not.toBeNull();
  });

  it("plans a session with a trimmed title and location and invites buddies, who can read it", async () => {
    const [alice, bob, carol] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await Promise.all([createBuddies(alice, bob), createBuddies(carol, alice)]);
    await signInAs(alice);
    const scheduledAt = hoursFromNow(20);

    const result = await createSession({
      status: "planned",
      scheduledAt: scheduledAt.toISOString(),
      title: "  Leg day ",
      location: " Impuls Ozas  ",
      inviteeIds: [bob.id, carol.id, bob.id],
    });

    if (!result.ok) throw new Error(result.error);
    const [session] = await readOwnedSessions(alice);
    expect(session).toMatchObject({
      id: result.data.sessionId,
      status: "planned",
      title: "Leg day",
      location: "Impuls Ozas",
      started_at: null,
    });
    expect(Date.parse(session?.scheduled_at ?? "")).toBe(scheduledAt.getTime());
    expect(
      session?.session_participants
        .map(({ user_id, invite_status }) => ({ user_id, invite_status }))
        .sort((first, second) => first.user_id.localeCompare(second.user_id)),
    ).toEqual(
      [
        { user_id: alice.id, invite_status: "accepted" },
        { user_id: bob.id, invite_status: "invited" },
        { user_id: carol.id, invite_status: "invited" },
      ].sort((first, second) => first.user_id.localeCompare(second.user_id)),
    );

    // E07-T03's Invitations tab: the invitee reads the invitation and the
    // session through RLS.
    const clientOfBob = await createClientAs(bob);
    const { data: invitations, error } = await clientOfBob
      .from("session_participants")
      .select("invite_status, session:gym_sessions!inner(id, title)")
      .eq("user_id", bob.id)
      .eq("invite_status", "invited");
    if (error) throw error;
    expect(invitations).toEqual([
      {
        invite_status: "invited",
        session: { id: result.data.sessionId, title: "Leg day" },
      },
    ]);
  });

  it("creates nothing when an invitee isn't a buddy (FORBIDDEN)", async () => {
    const [alice, bob, stranger] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await createBuddies(alice, bob);
    await createBuddyConnection({ requester: alice, addressee: stranger });
    await signInAs(alice);

    const results = await Promise.all([
      createSession({ status: "active", inviteeIds: [bob.id, stranger.id] }),
      createSession({ status: "active", inviteeIds: [alice.id] }),
    ]);

    expect(results).toEqual([
      { ok: false, error: "FORBIDDEN" },
      { ok: false, error: "FORBIDDEN" },
    ]);
    expect(await readOwnedSessions(alice)).toEqual([]);
  });

  it("rejects a planned time in the past; Start now ignores the time", async () => {
    const alice = await createUserWithProfile();
    await signInAs(alice);

    const planned = await createSession({
      status: "planned",
      scheduledAt: hoursFromNow(-1).toISOString(),
    });

    expect(planned).toEqual({
      ok: false,
      error: "VALIDATION",
      fields: { scheduledAt: "VALIDATION" },
    });
    expect(await readOwnedSessions(alice)).toEqual([]);
  });

  it("needs a signed-in user", async () => {
    expect(await createSession({ status: "active" })).toEqual({
      ok: false,
      error: "UNAUTHORIZED",
    });

    const { error } = await createAnonClient().rpc("create_gym_session", {
      session_status: "active",
    });
    expect(error?.code).toBe("42501");
  });
});

describe("getActiveSession", () => {
  it("is the latest started active session the user takes part in", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const [older, newer, invitedTo] = await Promise.all([
      createGymSession({ owner: alice, status: "active" }),
      createGymSession({
        owner: bob,
        status: "active",
        overrides: { title: "Bob's" },
      }),
      createGymSession({ owner: bob, status: "active" }),
      createGymSession({ owner: alice, status: "planned" }),
    ]);
    await Promise.all([
      setStartedAt(older.id, hoursFromNow(-3)),
      setStartedAt(newer.id, hoursFromNow(-1)),
      setStartedAt(invitedTo.id, hoursFromNow(-0.5)),
      addSessionParticipant({
        session: newer,
        user: alice,
        inviteStatus: "accepted",
      }),
      addSessionParticipant({ session: invitedTo, user: alice }),
    ]);
    await signInAs(alice);

    expect(await getActiveSession()).toMatchObject({
      id: newer.id,
      title: "Bob's",
    });
  });

  it("is null without an active session or signed out", async () => {
    const alice = await createUserWithProfile();
    await createGymSession({ owner: alice, status: "completed" });

    expect(await getActiveSession()).toBeNull();
    await signInAs(alice);
    expect(await getActiveSession()).toBeNull();
  });
});

describe("listRecentLocations", () => {
  it("lists the user's distinct locations, most recent first, at most 5", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const locations = [
      "Gym A",
      "Gym B",
      "gym a",
      "Gym C",
      "Gym D",
      "Gym E",
      "Gym F",
    ];
    for (const location of locations) {
      await createGymSession({ owner: alice, overrides: { location } });
    }
    const joined = await createGymSession({
      owner: bob,
      overrides: { location: "Bob's gym" },
    });
    await addSessionParticipant({
      session: joined,
      user: alice,
      inviteStatus: "accepted",
    });
    await createGymSession({ owner: bob, overrides: { location: "Hidden" } });
    await signInAs(alice);

    expect(await listRecentLocations()).toEqual([
      "Bob's gym",
      "Gym F",
      "Gym E",
      "Gym D",
      "Gym C",
    ]);
  });

  it("is empty when signed out", async () => {
    expect(await listRecentLocations()).toEqual([]);
  });
});

describe("getSession", () => {
  it("returns the session and its accepted, then invited participants, owner first (declined hidden from non-owners)", async () => {
    const [alice, bob, carol, dana] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const session = await createGymSession({
      owner: alice,
      overrides: { location: "Impuls" },
    });
    await addSessionParticipant({ session, user: bob });
    await addSessionParticipant({
      session,
      user: carol,
      inviteStatus: "accepted",
    });
    await addSessionParticipant({
      session,
      user: dana,
      inviteStatus: "declined",
    });
    await signInAs(bob);

    const details = await getSession(session.id);

    expect(details).toMatchObject({
      id: session.id,
      title: null,
      status: "planned",
      location: "Impuls",
      ownerId: alice.id,
    });
    expect(
      details?.participants.map(({ role, inviteStatus, user }) => [
        role,
        inviteStatus,
        user.id,
      ]),
    ).toEqual([
      ["owner", "accepted", alice.id],
      ["participant", "accepted", carol.id],
      ["participant", "invited", bob.id],
    ]);
  });

  it("is null for people who can't see it, unknown and malformed ids", async () => {
    const [alice, dana, stranger] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const session = await createGymSession({ owner: alice });
    await addSessionParticipant({
      session,
      user: dana,
      inviteStatus: "declined",
    });

    await signInAs(stranger);
    expect(await getSession(session.id)).toBeNull();
    await signInAs(dana);
    expect(await getSession(session.id)).toBeNull();
    expect(await getSession("00000000-0000-4000-8000-000000000000")).toBeNull();
    expect(await getSession("not-a-session")).toBeNull();
  });
});

describe("getBuddiesOverview → lastTrainedTogetherAt", () => {
  it("is the start of the latest completed session both were accepted in", async () => {
    const [alice, bob, carol, dana] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await Promise.all([
      createBuddies(alice, bob),
      createBuddies(alice, carol),
      createBuddies(dana, alice),
    ]);
    const [earlier, later, planned, withCarol, withDana] = await Promise.all([
      createGymSession({ owner: alice, status: "completed" }),
      createGymSession({ owner: bob, status: "completed" }),
      createGymSession({ owner: alice, status: "planned" }),
      createGymSession({ owner: alice, status: "completed" }),
      createGymSession({ owner: alice, status: "completed" }),
    ]);
    const earlierStart = hoursFromNow(-72);
    const laterStart = hoursFromNow(-24);
    await Promise.all([
      setStartedAt(earlier.id, earlierStart),
      setStartedAt(later.id, laterStart),
      addSessionParticipant({
        session: earlier,
        user: bob,
        inviteStatus: "accepted",
      }),
      addSessionParticipant({
        session: later,
        user: alice,
        inviteStatus: "accepted",
      }),
      addSessionParticipant({
        session: planned,
        user: bob,
        inviteStatus: "accepted",
      }),
      // Left before the end, or never joined: not trained together.
      addSessionParticipant({
        session: withCarol,
        user: carol,
        inviteStatus: "left",
      }),
      addSessionParticipant({ session: withDana, user: dana }),
    ]);
    await signInAs(alice);

    const { buddies } = await getBuddiesOverview();
    const lastTrainedTogetherById = Object.fromEntries(
      buddies.map((buddy) => [
        buddy.user.id,
        buddy.lastTrainedTogetherAt === null
          ? null
          : Date.parse(buddy.lastTrainedTogetherAt),
      ]),
    );

    expect(lastTrainedTogetherById).toEqual({
      [bob.id]: laterStart.getTime(),
      [carol.id]: null,
      [dana.id]: null,
    });

    // Bob sees the same date for Alice.
    await signInAs(bob);
    const [aliceForBob] = (await getBuddiesOverview()).buddies;
    expect(Date.parse(aliceForBob?.lastTrainedTogetherAt ?? "")).toBe(
      laterStart.getTime(),
    );
  });
});
