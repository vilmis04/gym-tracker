/**
 * Home's reads (E07-T07) against local Supabase, with Clerk mocked, as the
 * signed-in user through RLS: the onboarding's `countBuddies()` and
 * `countCompletedSessions()`, and that the active card / Up next
 * (`listUpcomingSessions()`) and the pending rows match what the pages they
 * open list.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { countBuddies, getBuddiesOverview } from "@/features/buddies/queries";
import {
  countCompletedSessions,
  countPendingSessionInvitations,
  listSessionHistory,
  listSessionInvitations,
  listUpcomingSessions,
} from "@/features/sessions/queries";

import {
  addSessionParticipant,
  createBuddyConnection,
  createGymSession,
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

beforeEach(() => {
  signOut();
  vi.stubEnv(
    "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
    "pk_test_Z3ltLXRyYWNrZXIuY2xlcmsuYWNjb3VudHMuZGV2JA",
  );
});

describe("countBuddies", () => {
  it("counts accepted buddies in both directions, as the Buddies page lists them", async () => {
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
      createBuddyConnection({
        requester: carol,
        addressee: alice,
        status: "accepted",
      }),
      // Not buddies (yet / any more).
      createBuddyConnection({ requester: dave, addressee: alice }),
      createBuddyConnection({
        requester: alice,
        addressee: erin,
        status: "declined",
      }),
      // Someone else's buddies.
      createBuddyConnection({
        requester: dave,
        addressee: erin,
        status: "accepted",
      }),
    ]);

    await signInAs(alice);
    const [buddyCount, overview] = await Promise.all([
      countBuddies(),
      getBuddiesOverview(),
    ]);
    expect(buddyCount).toBe(2);
    expect(overview.buddies).toHaveLength(buddyCount);

    await signInAs(erin);
    expect(await countBuddies()).toBe(1);
  });

  it("is 0 for a new user and when signed out", async () => {
    const newcomer = await createUserWithProfile();

    expect(await countBuddies()).toBe(0);
    await signInAs(newcomer);
    expect(await countBuddies()).toBe(0);
  });
});

describe("countCompletedSessions", () => {
  it("counts only completed sessions the user joined", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const [ownCompleted, joinedCompleted, leftCompleted, invitedCompleted] =
      await Promise.all([
        createGymSession({ owner: alice, status: "completed" }),
        createGymSession({ owner: bob, status: "completed" }),
        createGymSession({ owner: bob, status: "completed" }),
        createGymSession({ owner: bob, status: "completed" }),
        createGymSession({ owner: alice, status: "cancelled" }),
        createGymSession({ owner: alice, status: "active" }),
        createGymSession({ owner: alice, status: "planned" }),
      ]);
    await Promise.all([
      addSessionParticipant({
        session: joinedCompleted,
        user: alice,
        inviteStatus: "accepted",
      }),
      addSessionParticipant({
        session: leftCompleted,
        user: alice,
        inviteStatus: "left",
      }),
      addSessionParticipant({ session: invitedCompleted, user: alice }),
    ]);

    await signInAs(alice);
    const [completedCount, history] = await Promise.all([
      countCompletedSessions(),
      listSessionHistory(),
    ]);
    expect(completedCount).toBe(2);
    // The completed rows of Sessions › History (it also lists cancelled ones).
    expect(
      history.sessions
        .filter(({ status }) => status === "completed")
        .map(({ id }) => id)
        .toSorted(),
    ).toEqual([ownCompleted.id, joinedCompleted.id].toSorted());
  });

  it("is 0 for a new user and when signed out", async () => {
    const newcomer = await createUserWithProfile();
    await createGymSession({ owner: newcomer, status: "active" });

    expect(await countCompletedSessions()).toBe(0);
    await signInAs(newcomer);
    expect(await countCompletedSessions()).toBe(0);
  });
});

describe("Home's sections and the pages they open", () => {
  it("takes the active card and Up next from Upcoming, and the invitation count from the Invitations tab", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const [active, sooner] = await Promise.all([
      createGymSession({ owner: alice, status: "active" }),
      createGymSession({
        owner: alice,
        overrides: { scheduled_at: hoursFromNow(2) },
      }),
      createGymSession({
        owner: alice,
        overrides: { scheduled_at: hoursFromNow(30) },
      }),
    ]);
    const [invitation, finishedInvitation] = await Promise.all([
      createGymSession({ owner: bob }),
      createGymSession({ owner: bob, status: "completed" }),
    ]);
    await Promise.all([
      addSessionParticipant({ session: sooner, user: bob }),
      addSessionParticipant({ session: invitation, user: alice }),
      addSessionParticipant({ session: finishedInvitation, user: alice }),
    ]);

    await signInAs(alice);
    const [upcoming, invitationCount, invitations] = await Promise.all([
      listUpcomingSessions(),
      countPendingSessionInvitations(),
      listSessionInvitations(),
    ]);
    expect(upcoming.find(({ status }) => status === "active")?.id).toBe(
      active.id,
    );
    const upNext = upcoming.find(({ status }) => status === "planned");
    expect(upNext?.id).toBe(sooner.id);
    expect(upNext?.companions.invitedCount).toBe(1);
    expect(invitationCount).toBe(1);
    expect(invitations).toHaveLength(invitationCount);
  });
});
