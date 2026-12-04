/**
 * Managing a session from its page (E07-T05) against local Supabase, with
 * Clerk mocked: the `startSession()`, `completeSession()`, `reopenSession()`,
 * `cancelSession()`, `updateSessionDetails()`, `inviteToSession()` and
 * `removeSessionParticipant()` Server Actions through RLS as the signed-in
 * user, what everyone then reads (`getSession()`), and the migration's rules:
 * cancelled sessions are read-only, the owner re-invites people who said no.
 */
import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  cancelSession,
  completeSession,
  inviteToSession,
  removeSessionParticipant,
  reopenSession,
  startSession,
  updateSessionDetails,
} from "@/features/sessions/actions";
import {
  getOwnInviteStatus,
  getSession,
  listSessionInvitations,
} from "@/features/sessions/queries";

import {
  addSessionParticipant,
  createBuddyConnection,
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

const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

const signInAs = async (user: TestUser) => {
  clerkServer.userId = user.id;
  clerkServer.token = await signSupabaseJwt(user);
};

const signOut = () => {
  clerkServer.userId = null;
  clerkServer.token = null;
};

/** An owner's session (`status`) with an accepted member, who is a buddy. */
const createSessionWithMember = async (
  status: "planned" | "active" | "completed" | "cancelled" = "active",
  completedAt?: Date,
) => {
  const [owner, member] = await Promise.all([
    createUserWithProfile(),
    createUserWithProfile(),
  ]);
  await createBuddyConnection({
    requester: owner,
    addressee: member,
    status: "accepted",
  });
  const session = await createGymSession({ owner, status, completedAt });
  await addSessionParticipant({
    session,
    user: member,
    inviteStatus: "accepted",
  });
  return { owner, member, session };
};

const readSession = async (sessionId: string) => {
  const { data, error } = await createServiceClient()
    .from("gym_sessions")
    .select("status, title, location, scheduled_at, started_at, completed_at")
    .eq("id", sessionId)
    .single();
  if (error) throw error;
  return data;
};

const readParticipant = async (sessionId: string, user: TestUser) => {
  const { data, error } = await createServiceClient()
    .from("session_participants")
    .select("invite_status, invited_by, responded_at, created_at")
    .eq("session_id", sessionId)
    .eq("user_id", user.id)
    .single();
  if (error) throw error;
  return data;
};

const isMember = async (sessionId: string, user: TestUser) => {
  const { data, error } = await createServiceClient().rpc("is_session_member", {
    target_session_id: sessionId,
    target_user_id: user.id,
  });
  if (error) throw error;
  return data;
};

beforeEach(() => {
  signOut();
  vi.mocked(refresh).mockClear();
  vi.stubEnv(
    "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
    "pk_test_Z3ltLXRyYWNrZXIuY2xlcmsuYWNjb3VudHMuZGV2JA",
  );
});

describe("owner-only actions", () => {
  it("refuses edit, invite, remove and cancel from a member; the owner may", async () => {
    const { owner, member, session } = await createSessionWithMember();
    const buddy = await createUserWithProfile();
    await createBuddyConnection({
      requester: member,
      addressee: buddy,
      status: "accepted",
    });
    await signInAs(member);

    expect(
      await updateSessionDetails({
        sessionId: session.id,
        title: "Mine now",
        location: "",
      }),
    ).toEqual({ ok: false, error: "FORBIDDEN" });
    expect(
      await inviteToSession({ sessionId: session.id, inviteeIds: [buddy.id] }),
    ).toEqual({ ok: false, error: "FORBIDDEN" });
    // RLS shows a member no other row to update.
    expect(
      await removeSessionParticipant({
        sessionId: session.id,
        userId: owner.id,
      }),
    ).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await cancelSession({ sessionId: session.id })).toEqual({
      ok: false,
      error: "FORBIDDEN",
    });
    expect(await readSession(session.id)).toMatchObject({
      status: "active",
      title: null,
    });
    expect((await getSession(session.id))?.participants).toHaveLength(2);

    await signInAs(owner);
    expect(
      await updateSessionDetails({
        sessionId: session.id,
        title: "  Leg day ",
        location: "Gym+ Ozas",
      }),
    ).toEqual({ ok: true, data: undefined });
    expect(await readSession(session.id)).toMatchObject({
      title: "Leg day",
      location: "Gym+ Ozas",
    });
    expect(await cancelSession({ sessionId: session.id })).toEqual({
      ok: true,
      data: undefined,
    });
    expect((await readSession(session.id)).status).toBe("cancelled");
    expect(refresh).toHaveBeenCalledTimes(6);
  });
});

describe("removeSessionParticipant", () => {
  it("revokes the removed person's access; their participation is kept, marked removed", async () => {
    const { owner, member, session } = await createSessionWithMember();
    await signInAs(owner);

    expect(
      await removeSessionParticipant({
        sessionId: session.id,
        userId: member.id,
      }),
    ).toEqual({ ok: true, data: undefined });

    expect(await isMember(session.id, member)).toBe(false);
    // The row stays (Q4): E08's sets keep pointing at a real participation.
    expect((await readParticipant(session.id, member)).invite_status).toBe(
      "removed",
    );
    expect(
      (await getSession(session.id))?.participants.map(
        ({ user, inviteStatus }) => [user.id, inviteStatus],
      ),
    ).toEqual([
      [owner.id, "accepted"],
      [member.id, "removed"],
    ]);

    await signInAs(member);
    expect(await getSession(session.id)).toBeNull();
    expect(await getOwnInviteStatus(session.id)).toBe("removed");
    const asMember = await createClientAs(member);
    const { data: sessions } = await asMember
      .from("gym_sessions")
      .select("id")
      .eq("id", session.id);
    expect(sessions).toEqual([]);
    expect(await startSession({ sessionId: session.id })).toEqual({
      ok: false,
      error: "NOT_FOUND",
    });
  });

  it("removes an invitation too, but never the owner", async () => {
    const { owner, session } = await createSessionWithMember("planned");
    const invitee = await createUserWithProfile();
    await addSessionParticipant({ session, user: invitee });
    await signInAs(owner);

    expect(
      await removeSessionParticipant({
        sessionId: session.id,
        userId: invitee.id,
      }),
    ).toEqual({ ok: true, data: undefined });
    expect((await readParticipant(session.id, invitee)).invite_status).toBe(
      "removed",
    );
    expect(
      await removeSessionParticipant({
        sessionId: session.id,
        userId: owner.id,
      }),
    ).toEqual({ ok: false, error: "FORBIDDEN" });
    // Already removed: nothing to remove.
    expect(
      await removeSessionParticipant({
        sessionId: session.id,
        userId: invitee.id,
      }),
    ).toEqual({ ok: false, error: "NOT_FOUND" });
  });
});

describe("status changes", () => {
  it("lets any member start a planned session", async () => {
    const { member, session } = await createSessionWithMember("planned");
    await signInAs(member);

    expect(await startSession({ sessionId: session.id })).toEqual({
      ok: true,
      data: undefined,
    });
    const started = await readSession(session.id);
    expect(started.status).toBe("active");
    expect(started.started_at).not.toBeNull();
    expect(await startSession({ sessionId: session.id })).toEqual({
      ok: false,
      error: "NOT_FOUND",
    });
  });

  it("completes a session: completed for everyone, reopenable within the window", async () => {
    const { owner, member, session } = await createSessionWithMember("active");
    await signInAs(member);

    expect(await completeSession({ sessionId: session.id })).toEqual({
      ok: true,
      data: undefined,
    });
    const completed = await getSession(session.id);
    expect(completed).toMatchObject({
      status: "completed",
      isWithinEditWindow: true,
    });
    expect(completed?.completedAt).not.toBeNull();
    expect(await completeSession({ sessionId: session.id })).toEqual({
      ok: false,
      error: "NOT_FOUND",
    });

    // The owner sees the member's change on their next read (a refresh).
    await signInAs(owner);
    expect((await getSession(session.id))?.status).toBe("completed");
    expect(await reopenSession({ sessionId: session.id })).toEqual({
      ok: true,
      data: undefined,
    });
    expect(await readSession(session.id)).toMatchObject({
      status: "active",
      completed_at: null,
    });
    await signInAs(member);
    expect((await getSession(session.id))?.status).toBe("active");
  });

  it("reopens 6 days after completion but is LOCKED 8 days after", async () => {
    const recent = await createSessionWithMember(
      "completed",
      new Date(Date.now() - 6 * DAY_MILLISECONDS),
    );
    const old = await createSessionWithMember(
      "completed",
      new Date(Date.now() - 8 * DAY_MILLISECONDS),
    );

    await signInAs(old.member);
    expect((await getSession(old.session.id))?.isWithinEditWindow).toBe(false);
    expect(await reopenSession({ sessionId: old.session.id })).toEqual({
      ok: false,
      error: "LOCKED",
    });
    expect((await readSession(old.session.id)).status).toBe("completed");

    await signInAs(recent.member);
    expect((await getSession(recent.session.id))?.isWithinEditWindow).toBe(
      true,
    );
    expect(await reopenSession({ sessionId: recent.session.id })).toEqual({
      ok: true,
      data: undefined,
    });
  });
});

describe("cancelled sessions", () => {
  it("are read-only: no detail edits, no status change, no invitations", async () => {
    const { owner, session } = await createSessionWithMember("cancelled");
    const buddy = await createUserWithProfile();
    await createBuddyConnection({
      requester: owner,
      addressee: buddy,
      status: "accepted",
    });
    await signInAs(owner);

    expect(
      await updateSessionDetails({
        sessionId: session.id,
        title: "Renamed",
        location: "",
      }),
    ).toEqual({ ok: false, error: "NOT_FOUND" });
    expect(await startSession({ sessionId: session.id })).toEqual({
      ok: false,
      error: "NOT_FOUND",
    });
    expect(
      await inviteToSession({ sessionId: session.id, inviteeIds: [buddy.id] }),
    ).toEqual({ ok: false, error: "FORBIDDEN" });

    // Directly, the trigger refuses it (also for the service role).
    const { error } = await (
      await createClientAs(owner)
    )
      .from("gym_sessions")
      .update({ title: "Renamed" })
      .eq("id", session.id);
    expect(error).toMatchObject({
      code: "23514",
      message: "session_cancelled_read_only",
    });
    const { error: serviceError } = await createServiceClient()
      .from("gym_sessions")
      .update({ location: "Elsewhere" })
      .eq("id", session.id);
    expect(serviceError?.message).toBe("session_cancelled_read_only");
    expect(await readSession(session.id)).toMatchObject({
      status: "cancelled",
      title: null,
      location: null,
    });
  });
});

describe("updateSessionDetails", () => {
  it("changes a planned session's time, clears title and location with empty text", async () => {
    const [owner] = await Promise.all([createUserWithProfile()]);
    const session = await createGymSession({
      owner,
      overrides: { title: "Old", location: "Old gym" },
    });
    const nextWeek = new Date(Date.now() + 7 * DAY_MILLISECONDS);
    await signInAs(owner);

    expect(
      await updateSessionDetails({
        sessionId: session.id,
        title: " ",
        location: "",
        scheduledAt: nextWeek.toISOString(),
      }),
    ).toEqual({ ok: true, data: undefined });
    const updated = await readSession(session.id);
    expect(updated).toMatchObject({ title: null, location: null });
    expect(new Date(updated.scheduled_at).getTime()).toBe(nextWeek.getTime());

    expect(
      await updateSessionDetails({
        sessionId: session.id,
        title: "",
        location: "",
        scheduledAt: new Date(Date.now() - DAY_MILLISECONDS).toISOString(),
      }),
    ).toEqual({
      ok: false,
      error: "VALIDATION",
      fields: { scheduledAt: "VALIDATION" },
    });
  });

  it("doesn't move the time of a session that has started", async () => {
    const { owner, session } = await createSessionWithMember("active");
    await signInAs(owner);

    expect(
      await updateSessionDetails({
        sessionId: session.id,
        title: "Leg day",
        location: "",
        scheduledAt: new Date(Date.now() + DAY_MILLISECONDS).toISOString(),
      }),
    ).toEqual({ ok: false, error: "NOT_FOUND" });
    expect((await readSession(session.id)).title).toBeNull();
  });
});

describe("inviteToSession", () => {
  it("invites new buddies and re-invites those who declined, left or were removed", async () => {
    const { owner, session } = await createSessionWithMember("planned");
    const [newBuddy, decliner, leaver, removed] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await Promise.all(
      [newBuddy, decliner, leaver, removed].map((buddy) =>
        createBuddyConnection({
          requester: owner,
          addressee: buddy,
          status: "accepted",
        }),
      ),
    );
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
    const declinedAt = (await readParticipant(session.id, decliner)).created_at;
    await signInAs(owner);

    expect(
      await inviteToSession({
        sessionId: session.id,
        inviteeIds: [
          newBuddy.id,
          decliner.id,
          leaver.id,
          removed.id,
          newBuddy.id,
        ],
      }),
    ).toEqual({ ok: true, data: undefined });

    for (const user of [newBuddy, decliner, leaver, removed]) {
      expect(await readParticipant(session.id, user)).toMatchObject({
        invite_status: "invited",
        invited_by: owner.id,
        responded_at: null,
      });
    }
    // A fresh invitation: it is the newest in their Invitations tab.
    expect(
      (await readParticipant(session.id, decliner)).created_at > declinedAt,
    ).toBe(true);
    await signInAs(decliner);
    expect((await listSessionInvitations()).map(({ id }) => id)).toEqual([
      session.id,
    ]);
    expect((await getSession(session.id))?.viewer.inviteStatus).toBe("invited");
  });

  it("leaves people already going or invited as they are", async () => {
    const { owner, member, session } = await createSessionWithMember("active");
    const invitee = await createUserWithProfile();
    await createBuddyConnection({
      requester: owner,
      addressee: invitee,
      status: "accepted",
    });
    await addSessionParticipant({ session, user: invitee });
    await signInAs(owner);

    expect(
      await inviteToSession({
        sessionId: session.id,
        inviteeIds: [member.id, invitee.id],
      }),
    ).toEqual({ ok: true, data: undefined });
    expect((await readParticipant(session.id, member)).invite_status).toBe(
      "accepted",
    );
    expect((await readParticipant(session.id, invitee)).invite_status).toBe(
      "invited",
    );
  });

  it("invites nobody when one of them isn't a buddy, or the session is over", async () => {
    const { owner, session } = await createSessionWithMember("planned");
    const [buddy, stranger, formerBuddy] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    await createBuddyConnection({
      requester: owner,
      addressee: buddy,
      status: "accepted",
    });
    // Declined earlier and no longer a buddy: can't be re-invited either.
    await addSessionParticipant({
      session,
      user: formerBuddy,
      inviteStatus: "declined",
    });
    await signInAs(owner);

    expect(
      await inviteToSession({
        sessionId: session.id,
        inviteeIds: [buddy.id, stranger.id],
      }),
    ).toEqual({ ok: false, error: "FORBIDDEN" });
    expect(
      await inviteToSession({
        sessionId: session.id,
        inviteeIds: [buddy.id, formerBuddy.id],
      }),
    ).toEqual({ ok: false, error: "FORBIDDEN" });
    const { data: rows } = await createServiceClient()
      .from("session_participants")
      .select("user_id, invite_status")
      .eq("session_id", session.id)
      .in("user_id", [buddy.id, stranger.id, formerBuddy.id]);
    expect(rows).toEqual([
      { user_id: formerBuddy.id, invite_status: "declined" },
    ]);

    const completed = await createGymSession({ owner, status: "completed" });
    expect(
      await inviteToSession({
        sessionId: completed.id,
        inviteeIds: [buddy.id],
      }),
    ).toEqual({ ok: false, error: "FORBIDDEN" });
  });

  it("only the owner re-invites: a decliner can't invite themselves back", async () => {
    const { session } = await createSessionWithMember("planned");
    const decliner = await createUserWithProfile();
    await addSessionParticipant({
      session,
      user: decliner,
      inviteStatus: "declined",
    });

    const { error } = await (
      await createClientAs(decliner)
    )
      .from("session_participants")
      .update({ invite_status: "invited" })
      .eq("session_id", session.id)
      .eq("user_id", decliner.id);

    expect(error).toMatchObject({
      code: "42501",
      message: "session_reinvite_owner_only",
    });
  });
});

describe("signed out and malformed input", () => {
  it("is UNAUTHORIZED signed out and VALIDATION for a malformed id", async () => {
    const { session } = await createSessionWithMember();

    expect(await completeSession({ sessionId: session.id })).toEqual({
      ok: false,
      error: "UNAUTHORIZED",
    });
    expect(await completeSession({ sessionId: "nope" })).toMatchObject({
      ok: false,
      error: "VALIDATION",
    });
    expect(
      await inviteToSession({ sessionId: session.id, inviteeIds: [] }),
    ).toMatchObject({ ok: false, error: "VALIDATION" });
  });
});
