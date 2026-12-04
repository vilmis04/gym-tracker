/**
 * Answering session invitations and leaving a session (E07-T04) against
 * local Supabase, with Clerk mocked: the `acceptSessionInvitation()`,
 * `declineSessionInvitation()` and `leaveSession()` Server Actions through
 * RLS as the signed-in user, what each user then sees (`getSession()`, the
 * Sessions page's lists, `is_session_member()`), `getOwnInviteStatus()` for
 * the session page's redirect, and the `session_invitation_closed` trigger.
 */
import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  acceptSessionInvitation,
  declineSessionInvitation,
  leaveSession,
} from "@/features/sessions/actions";
import {
  countPendingSessionInvitations,
  getOwnInviteStatus,
  getSession,
  listSessionInvitations,
  listUpcomingSessions,
} from "@/features/sessions/queries";

import {
  addSessionParticipant,
  createGymSession,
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
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

const signInAs = async (user: TestUser) => {
  clerkServer.userId = user.id;
  clerkServer.token = await signSupabaseJwt(user);
};

const signOut = () => {
  clerkServer.userId = null;
  clerkServer.token = null;
};

/** A planned session of a new owner with `inviteStatus` for a new user. */
const createInvitation = async (
  inviteStatus: "invited" | "accepted" = "invited",
) => {
  const [owner, invitee] = await Promise.all([
    createUserWithProfile(),
    createUserWithProfile(),
  ]);
  const session = await createGymSession({ owner });
  await addSessionParticipant({ session, user: invitee, inviteStatus });
  return { owner, invitee, session };
};

/** `is_session_member()` as the service role (may ask about anyone). */
const isMember = async (sessionId: string, user: TestUser) => {
  const { data, error } = await createServiceClient().rpc("is_session_member", {
    target_session_id: sessionId,
    target_user_id: user.id,
  });
  if (error) throw error;
  return data;
};

const readInviteStatus = async (sessionId: string, user: TestUser) => {
  const { data, error } = await createServiceClient()
    .from("session_participants")
    .select("invite_status, responded_at")
    .eq("session_id", sessionId)
    .eq("user_id", user.id)
    .single();
  if (error) throw error;
  return data;
};

const statusesSeenBy = async (sessionId: string) =>
  (await getSession(sessionId))?.participants.map(({ user, inviteStatus }) => [
    user.id,
    inviteStatus,
  ]);

beforeEach(() => {
  signOut();
  vi.mocked(refresh).mockClear();
  vi.stubEnv(
    "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
    "pk_test_Z3ltLXRyYWNrZXIuY2xlcmsuYWNjb3VudHMuZGV2JA",
  );
});

describe("acceptSessionInvitation", () => {
  it("makes the invitee a member: the session moves from Invitations to Upcoming and they may log in it", async () => {
    const { owner, invitee, session } = await createInvitation();
    await signInAs(invitee);
    expect(await countPendingSessionInvitations()).toBe(1);
    expect(await isMember(session.id, invitee)).toBe(false);

    expect(await acceptSessionInvitation({ sessionId: session.id })).toEqual({
      ok: true,
      data: undefined,
    });

    expect(refresh).toHaveBeenCalledOnce();
    expect(await listSessionInvitations()).toEqual([]);
    expect(await countPendingSessionInvitations()).toBe(0);
    expect((await listUpcomingSessions()).map(({ id }) => id)).toEqual([
      session.id,
    ]);
    // E08's logging policies check exactly this.
    expect(await isMember(session.id, invitee)).toBe(true);
    const { data: memberAnswer } = await (
      await createClientAs(invitee)
    ).rpc("is_session_member", {
      target_session_id: session.id,
      target_user_id: invitee.id,
    });
    expect(memberAnswer).toBe(true);
    expect((await getSession(session.id))?.viewer).toEqual({
      userId: invitee.id,
      inviteStatus: "accepted",
      isOwner: false,
      inviterName: owner.displayName,
    });
    expect((await readInviteStatus(session.id, invitee)).responded_at).not.toBe(
      null,
    );
  });

  it("is NOT_FOUND when there is no pending invitation (answered, removed or never invited)", async () => {
    const { owner, invitee, session } = await createInvitation("accepted");
    const [declined, removed, stranger] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await addSessionParticipant({
      session,
      user: declined,
      inviteStatus: "declined",
    });
    await addSessionParticipant({
      session,
      user: removed,
      inviteStatus: "removed",
    });

    for (const user of [invitee, declined, removed, stranger, owner]) {
      await signInAs(user);
      expect(await acceptSessionInvitation({ sessionId: session.id })).toEqual({
        ok: false,
        error: "NOT_FOUND",
      });
    }
    expect((await readInviteStatus(session.id, declined)).invite_status).toBe(
      "declined",
    );
    expect(refresh).toHaveBeenCalledTimes(5);
  });

  it.each(["completed", "cancelled"] as const)(
    "is CONFLICT for a %s session, which can still be declined",
    async (status) => {
      const [owner, invitee] = await Promise.all([
        createUserWithProfile(),
        createUserWithProfile(),
      ]);
      const session = await createGymSession({ owner, status });
      await addSessionParticipant({ session, user: invitee });
      await signInAs(invitee);

      expect(await acceptSessionInvitation({ sessionId: session.id })).toEqual({
        ok: false,
        error: "CONFLICT",
      });
      const { error } = await (
        await createClientAs(invitee)
      )
        .from("session_participants")
        .update({ invite_status: "accepted" })
        .eq("session_id", session.id)
        .eq("user_id", invitee.id);
      expect(error).toMatchObject({
        code: "23514",
        message: "session_invitation_closed",
      });
      expect((await readInviteStatus(session.id, invitee)).invite_status).toBe(
        "invited",
      );

      expect(await declineSessionInvitation({ sessionId: session.id })).toEqual(
        { ok: true, data: undefined },
      );
    },
  );

  it("needs a signed-in user and a session id", async () => {
    const { session } = await createInvitation();

    expect(await acceptSessionInvitation({ sessionId: session.id })).toEqual({
      ok: false,
      error: "UNAUTHORIZED",
    });
    expect(await acceptSessionInvitation({ sessionId: "not-an-id" })).toEqual({
      ok: false,
      error: "VALIDATION",
      fields: { sessionId: "VALIDATION" },
    });
  });
});

describe("declineSessionInvitation", () => {
  it("hides the invitation and the session from the invitee; the owner sees Declined, other participants don't", async () => {
    const { owner, invitee, session } = await createInvitation();
    const member = await createUserWithProfile();
    await addSessionParticipant({
      session,
      user: member,
      inviteStatus: "accepted",
    });
    await signInAs(invitee);

    expect(await declineSessionInvitation({ sessionId: session.id })).toEqual({
      ok: true,
      data: undefined,
    });

    expect(refresh).toHaveBeenCalledOnce();
    expect(await listSessionInvitations()).toEqual([]);
    expect(await countPendingSessionInvitations()).toBe(0);
    expect(await listUpcomingSessions()).toEqual([]);
    expect(await getSession(session.id)).toBeNull();
    expect(await getOwnInviteStatus(session.id)).toBe("declined");
    expect(await isMember(session.id, invitee)).toBe(false);

    await signInAs(owner);
    expect(await statusesSeenBy(session.id)).toEqual([
      [owner.id, "accepted"],
      [member.id, "accepted"],
      [invitee.id, "declined"],
    ]);
    await signInAs(member);
    expect(await statusesSeenBy(session.id)).toEqual([
      [owner.id, "accepted"],
      [member.id, "accepted"],
    ]);
  });

  it("is NOT_FOUND once the invitation was answered", async () => {
    const { invitee, session } = await createInvitation("accepted");
    await signInAs(invitee);

    expect(await declineSessionInvitation({ sessionId: session.id })).toEqual({
      ok: false,
      error: "NOT_FOUND",
    });
    expect((await readInviteStatus(session.id, invitee)).invite_status).toBe(
      "accepted",
    );
  });
});

describe("leaveSession", () => {
  it("hides the session and its participants from the leaver, who is no longer a member; the owner sees Left", async () => {
    const { owner, invitee, session } = await createInvitation("accepted");
    await signInAs(invitee);
    expect(await isMember(session.id, invitee)).toBe(true);

    expect(await leaveSession({ sessionId: session.id })).toEqual({
      ok: true,
      data: undefined,
    });

    expect(refresh).toHaveBeenCalledOnce();
    expect(await isMember(session.id, invitee)).toBe(false);
    expect(await getSession(session.id)).toBeNull();
    expect(await getOwnInviteStatus(session.id)).toBe("left");
    expect(await listUpcomingSessions()).toEqual([]);
    const asLeaver = await createClientAs(invitee);
    const [sessions, participants] = await Promise.all([
      asLeaver.from("gym_sessions").select("id").eq("id", session.id),
      asLeaver
        .from("session_participants")
        .select("user_id, invite_status")
        .eq("session_id", session.id),
    ]);
    expect(sessions.data).toEqual([]);
    // Only their own row (the session page's redirect reads it).
    expect(participants.data).toEqual([
      { user_id: invitee.id, invite_status: "left" },
    ]);

    await signInAs(owner);
    expect(await statusesSeenBy(session.id)).toEqual([
      [owner.id, "accepted"],
      [invitee.id, "left"],
    ]);
  });

  it("is FORBIDDEN for the owner, who stays (they cancel instead)", async () => {
    const { owner, session } = await createInvitation();
    await signInAs(owner);

    expect(await leaveSession({ sessionId: session.id })).toEqual({
      ok: false,
      error: "FORBIDDEN",
    });
    expect((await readInviteStatus(session.id, owner)).invite_status).toBe(
      "accepted",
    );
    expect(await isMember(session.id, owner)).toBe(true);
  });

  it("is NOT_FOUND for someone who hasn't joined (invited, already left, stranger)", async () => {
    const { invitee, session } = await createInvitation();
    const [leaver, stranger] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await addSessionParticipant({
      session,
      user: leaver,
      inviteStatus: "left",
    });

    for (const user of [invitee, leaver, stranger]) {
      await signInAs(user);
      expect(await leaveSession({ sessionId: session.id })).toEqual({
        ok: false,
        error: "NOT_FOUND",
      });
    }
    expect((await readInviteStatus(session.id, invitee)).invite_status).toBe(
      "invited",
    );
  });

  it("is UNAUTHORIZED when signed out", async () => {
    const { session } = await createInvitation("accepted");

    expect(await leaveSession({ sessionId: session.id })).toEqual({
      ok: false,
      error: "UNAUTHORIZED",
    });
  });
});

describe("getSession for the session page", () => {
  it("tells an invited user who invited them; the owner sees every answer, going first", async () => {
    const { owner, invitee, session } = await createInvitation();
    const [member, decliner, leaver, removed] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    // Sequential: the order follows when they were invited.
    await addSessionParticipant({
      session,
      user: decliner,
      inviteStatus: "declined",
    });
    await addSessionParticipant({
      session,
      user: leaver,
      inviteStatus: "left",
    });
    await addSessionParticipant({
      session,
      user: removed,
      inviteStatus: "removed",
    });
    await addSessionParticipant({
      session,
      user: member,
      inviteStatus: "accepted",
    });

    await signInAs(invitee);
    const preview = await getSession(session.id);
    expect(preview?.viewer).toEqual({
      userId: invitee.id,
      inviteStatus: "invited",
      isOwner: false,
      inviterName: owner.displayName,
    });
    expect(preview?.participants.map(({ user }) => user.id)).toEqual([
      owner.id,
      member.id,
      invitee.id,
    ]);

    await signInAs(owner);
    const ownView = await getSession(session.id);
    expect(ownView?.viewer).toEqual({
      userId: owner.id,
      inviteStatus: "accepted",
      isOwner: true,
      inviterName: null,
    });
    expect(await statusesSeenBy(session.id)).toEqual([
      [owner.id, "accepted"],
      [member.id, "accepted"],
      [invitee.id, "invited"],
      [decliner.id, "declined"],
      [leaver.id, "left"],
      [removed.id, "removed"],
    ]);
  });

  it("getOwnInviteStatus is null for strangers, malformed ids and signed out", async () => {
    const { session } = await createInvitation();
    expect(await getOwnInviteStatus(session.id)).toBeNull();
    await signInAs(await createUserWithProfile());
    expect(await getOwnInviteStatus(session.id)).toBeNull();
    expect(await getOwnInviteStatus("not-a-session")).toBeNull();
  });
});
