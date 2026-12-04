/**
 * The Sessions page's lists (E07-T03) against local Supabase, with Clerk
 * mocked: `listUpcomingSessions()`, `listSessionInvitations()` and its count
 * `countPendingSessionInvitations()` (Home's row), and the History pages
 * (`listSessionHistory()`, the `list_session_history` RPC, and the
 * `loadSessionHistoryPage()` Server Action), all through RLS as the
 * signed-in user.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { loadSessionHistoryPage } from "@/features/sessions/actions";
import {
  countPendingSessionInvitations,
  listSessionHistory,
  listSessionInvitations,
  listUpcomingSessions,
} from "@/features/sessions/queries";
import type {
  SessionHistoryCursor,
  SessionHistoryItem,
} from "@/features/sessions/sessions.types";
import type { Tables } from "@/types/database";

import {
  addSessionParticipant,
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
  new Date(Date.now() + hours * HOUR_MILLISECONDS).toISOString();

/** Sets a session's start (service role; the status stays). */
const setStartedAt = async (sessionId: string, startedAt: string) => {
  const { error } = await createServiceClient()
    .from("gym_sessions")
    .update({ started_at: startedAt })
    .eq("id", sessionId);
  if (error) throw error;
};

/** A completed session of `owner` that started at `startedAt`. */
const createCompletedSession = async (
  owner: TestUser,
  startedAt: string,
  title: string | null = null,
) => {
  const session = await createGymSession({
    owner,
    status: "completed",
    overrides: { title },
  });
  await setStartedAt(session.id, startedAt);
  return session;
};

const planSession = (
  owner: TestUser,
  scheduledAt: string,
  title: string | null = null,
) =>
  createGymSession({
    owner,
    overrides: { scheduled_at: scheduledAt, title },
  });

/** Reads every History page through the Server Action, as the list does. */
const readAllHistoryPages = async () => {
  const firstPage = await listSessionHistory();
  const pages: SessionHistoryItem[][] = [[...firstPage.sessions]];
  let cursor: SessionHistoryCursor | null = firstPage.nextCursor;
  while (cursor !== null) {
    const result = await loadSessionHistoryPage({ cursor });
    if (!result.ok) throw new Error(result.error);
    pages.push([...result.data.sessions]);
    cursor = result.data.nextCursor;
  }
  return pages;
};

const idsOf = (sessions: readonly Pick<Tables<"gym_sessions">, "id">[]) =>
  sessions.map((session) => session.id);

beforeEach(() => {
  signOut();
  vi.stubEnv(
    "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
    "pk_test_Z3ltLXRyYWNrZXIuY2xlcmsuYWNjb3VudHMuZGV2JA",
  );
});

describe("listUpcomingSessions", () => {
  it("lists active sessions first (latest started on top), then planned ones soonest first", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const laterPlan = await planSession(alice, hoursFromNow(48), "Later");
    const soonerPlan = await planSession(alice, hoursFromNow(2), "Sooner");
    const olderActive = await createGymSession({
      owner: alice,
      status: "active",
    });
    await setStartedAt(olderActive.id, hoursFromNow(-3));
    // Bob's active session Alice joined.
    const joinedActive = await createGymSession({
      owner: bob,
      status: "active",
    });
    await addSessionParticipant({
      session: joinedActive,
      user: alice,
      inviteStatus: "accepted",
    });
    await signInAs(alice);

    const sessions = await listUpcomingSessions();

    expect(idsOf(sessions)).toEqual([
      joinedActive.id,
      olderActive.id,
      soonerPlan.id,
      laterPlan.id,
    ]);
    expect(sessions[2]).toMatchObject({
      title: "Sooner",
      status: "planned",
      startedAt: null,
    });
  });

  it("leaves out finished sessions, unanswered or declined invitations and other users' sessions", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const plan = await planSession(alice, hoursFromNow(5));
    await Promise.all([
      createGymSession({ owner: alice, status: "completed" }),
      createGymSession({ owner: alice, status: "cancelled" }),
      createGymSession({ owner: bob, status: "active" }),
    ]);
    const [invitedTo, declined] = await Promise.all([
      planSession(bob, hoursFromNow(6)),
      planSession(bob, hoursFromNow(7)),
    ]);
    await Promise.all([
      addSessionParticipant({ session: invitedTo, user: alice }),
      addSessionParticipant({
        session: declined,
        user: alice,
        inviteStatus: "declined",
      }),
    ]);
    await signInAs(alice);

    expect(idsOf(await listUpcomingSessions())).toEqual([plan.id]);
  });

  it("says who else is coming: organizer first, not me, unanswered invitees counted", async () => {
    const [alice, bob, carol, dave, erin] = await Promise.all([
      createUserWithProfile({ displayName: "Alice Owner" }),
      createUserWithProfile({ displayName: "Bob Builder" }),
      createUserWithProfile({ displayName: "Carol Joined" }),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const session = await planSession(alice, hoursFromNow(3));
    // One after the other: the list follows the order of invitation.
    await addSessionParticipant({
      session,
      user: bob,
      inviteStatus: "accepted",
    });
    await Promise.all([
      addSessionParticipant({ session, user: carol, inviteStatus: "accepted" }),
      addSessionParticipant({ session, user: dave }),
      addSessionParticipant({ session, user: erin, inviteStatus: "declined" }),
    ]);
    const solo = await planSession(alice, hoursFromNow(4));
    await signInAs(bob);

    const [listed] = await listUpcomingSessions();

    expect(listed?.companions.going.map((user) => user.displayName)).toEqual([
      "Alice Owner",
      "Carol Joined",
    ]);
    expect(listed?.companions.invitedCount).toBe(1);

    await signInAs(alice);
    const ownSessions = await listUpcomingSessions();
    expect(
      ownSessions.map(({ id, companions }) => ({ id, companions })),
    ).toEqual([
      {
        id: session.id,
        companions: {
          going: [
            expect.objectContaining({ id: bob.id }),
            expect.objectContaining({ id: carol.id }),
          ],
          invitedCount: 1,
        },
      },
      { id: solo.id, companions: { going: [], invitedCount: 0 } },
    ]);
  });

  it("is empty when signed out", async () => {
    expect(await listUpcomingSessions()).toEqual([]);
  });
});

describe("listSessionInvitations and countPendingSessionInvitations", () => {
  it("lists pending invitations to planned and active sessions, newest first, with who invited, and counts the same", async () => {
    const [alice, bob, carol] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile({ displayName: "Bob Builder" }),
      createUserWithProfile({ displayName: "Carol Coach" }),
    ]);
    const [fromBob, fromCarol, accepted, declined, finished] =
      await Promise.all([
        planSession(bob, hoursFromNow(30), "Upper body"),
        createGymSession({ owner: carol, status: "active" }),
        planSession(bob, hoursFromNow(10)),
        planSession(bob, hoursFromNow(11)),
        createGymSession({ owner: carol, status: "active" }),
      ]);
    await addSessionParticipant({ session: fromBob, user: alice });
    await addSessionParticipant({ session: fromCarol, user: alice });
    await Promise.all([
      addSessionParticipant({
        session: accepted,
        user: alice,
        inviteStatus: "accepted",
      }),
      addSessionParticipant({
        session: declined,
        user: alice,
        inviteStatus: "declined",
      }),
      addSessionParticipant({ session: finished, user: alice }),
    ]);
    // Finished before Alice answered: no longer something to respond to.
    await createServiceClient()
      .from("gym_sessions")
      .update({ status: "completed" })
      .eq("id", finished.id)
      .throwOnError();
    await signInAs(alice);

    const [invitations, count] = await Promise.all([
      listSessionInvitations(),
      countPendingSessionInvitations(),
    ]);

    expect(invitations).toEqual([
      expect.objectContaining({
        id: fromCarol.id,
        status: "active",
        inviterName: "Carol Coach",
      }),
      expect.objectContaining({
        id: fromBob.id,
        title: "Upper body",
        status: "planned",
        inviterName: "Bob Builder",
      }),
    ]);
    expect(count).toBe(invitations.length);
  });

  it("only shows the signed-in user's own invitations", async () => {
    const [alice, bob, carol] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const session = await planSession(alice, hoursFromNow(5));
    await addSessionParticipant({ session, user: bob });
    await signInAs(carol);

    expect(await listSessionInvitations()).toEqual([]);
    expect(await countPendingSessionInvitations()).toBe(0);

    // The organizer isn't invited to their own session.
    await signInAs(alice);
    expect(await countPendingSessionInvitations()).toBe(0);
  });

  it("is empty when signed out", async () => {
    expect(await listSessionInvitations()).toEqual([]);
    expect(await countPendingSessionInvitations()).toBe(0);
  });
});

describe("session history", () => {
  it("lists completed and cancelled sessions newest first, by start or planned time", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const lastWeek = await createCompletedSession(alice, hoursFromNow(-168));
    const yesterday = await createCompletedSession(alice, hoursFromNow(-24));
    // Cancelled before it started: placed by its planned time.
    const cancelledPlan = await planSession(alice, hoursFromNow(-48));
    await createServiceClient()
      .from("gym_sessions")
      .update({ status: "cancelled" })
      .eq("id", cancelledPlan.id)
      .throwOnError();
    const joined = await createCompletedSession(bob, hoursFromNow(-2));
    await addSessionParticipant({
      session: joined,
      user: alice,
      inviteStatus: "accepted",
    });
    // Not Alice's history: still upcoming, only invited, declined, Bob's own.
    await planSession(alice, hoursFromNow(-100));
    await createGymSession({ owner: alice, status: "active" });
    const [invitedOnly, declined] = await Promise.all([
      createCompletedSession(bob, hoursFromNow(-3)),
      createCompletedSession(bob, hoursFromNow(-4)),
      createCompletedSession(bob, hoursFromNow(-5)),
    ]);
    await Promise.all([
      addSessionParticipant({ session: invitedOnly, user: alice }),
      addSessionParticipant({
        session: declined,
        user: alice,
        inviteStatus: "declined",
      }),
    ]);
    await signInAs(alice);

    const page = await listSessionHistory();

    expect(idsOf(page.sessions)).toEqual([
      joined.id,
      yesterday.id,
      cancelledPlan.id,
      lastWeek.id,
    ]);
    expect(page.nextCursor).toBeNull();
    expect(page.sessions[2]).toMatchObject({
      status: "cancelled",
      startedAt: null,
    });
    expect(page.sessions[0]?.companions.going).toEqual([
      expect.objectContaining({ id: bob.id }),
    ]);
  });

  it("pages 20 at a time without repeating or skipping a session, even with equal start times", async () => {
    const alice = await createUserWithProfile();
    // 45 sessions; five share one start time across the first page break.
    const sharedStart = hoursFromNow(-20);
    const created = await Promise.all(
      Array.from({ length: 45 }, (_, index) =>
        createCompletedSession(
          alice,
          index >= 16 && index < 21 ? sharedStart : hoursFromNow(-index - 1),
        ),
      ),
    );
    await signInAs(alice);

    const pages = await readAllHistoryPages();

    expect(pages.map((page) => page.length)).toEqual([20, 20, 5]);
    const listedIds = pages.flat().map((session) => session.id);
    expect(new Set(listedIds).size).toBe(45);
    expect(listedIds.toSorted()).toEqual(idsOf(created).toSorted());
    // Newest first throughout.
    const starts = pages
      .flat()
      .map((session) => Date.parse(session.happenedAt));
    expect(starts).toEqual(starts.toSorted((first, second) => second - first));
  });

  it("doesn't repeat sessions when a newer one finishes between two pages", async () => {
    const alice = await createUserWithProfile();
    await Promise.all(
      Array.from({ length: 25 }, (_, index) =>
        createCompletedSession(alice, hoursFromNow(-index - 10)),
      ),
    );
    await signInAs(alice);
    const firstPage = await listSessionHistory();
    if (firstPage.nextCursor === null) throw new Error("Expected more pages");

    await createCompletedSession(alice, hoursFromNow(-1));
    const result = await loadSessionHistoryPage({
      cursor: firstPage.nextCursor,
    });

    if (!result.ok) throw new Error(result.error);
    expect(result.data.sessions).toHaveLength(5);
    expect(result.data.nextCursor).toBeNull();
    const firstIds = new Set(idsOf(firstPage.sessions));
    expect(
      result.data.sessions.filter((session) => firstIds.has(session.id)),
    ).toEqual([]);
  });

  it("needs a signed-in user", async () => {
    const alice = await createUserWithProfile();
    await createCompletedSession(alice, hoursFromNow(-1));

    const { error } = await createAnonClient().rpc("list_session_history");
    expect(error?.code).toBe("42501");
    const { data } = await (
      await createClientAs(alice)
    ).rpc("list_session_history");
    expect(data).toHaveLength(1);

    expect(await listSessionHistory()).toEqual({
      sessions: [],
      nextCursor: null,
    });
    expect(
      await loadSessionHistoryPage({
        cursor: {
          happenedAt: hoursFromNow(0),
          sessionId: "00000000-0000-4000-8000-000000000000",
        },
      }),
    ).toEqual({ ok: false, error: "UNAUTHORIZED" });
  });

  it("rejects a malformed cursor", async () => {
    const alice = await createUserWithProfile();
    await signInAs(alice);

    const results = await Promise.all([
      loadSessionHistoryPage({
        cursor: { happenedAt: "yesterday", sessionId: "not-an-id" },
      }),
      // @ts-expect-error -- input from the browser can be anything
      loadSessionHistoryPage({ cursor: null }),
    ]);

    expect(results.map((result) => result.ok)).toEqual([false, false]);
    expect(results.map((result) => !result.ok && result.error)).toEqual([
      "VALIDATION",
      "VALIDATION",
    ]);
  });
});
