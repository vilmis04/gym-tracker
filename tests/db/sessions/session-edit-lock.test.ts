/**
 * The edit lock after completion (E07-T06, decision D7) against local
 * Supabase, with Clerk mocked: `is_session_editable()` (also as the session
 * page's `isEditable`), and the session-level writes it guards 6 vs 8 days
 * after completion — detail edits, reopen (also in
 * `session-management.test.ts`), leaving and removing — through the Server
 * Actions (`LOCKED`) and directly (`session_locked`, also for the service
 * role). "Mocked time": `completed_at` is backdated with the factory.
 *
 * Sets, exercises and notes don't exist yet: E08's write policies use
 * `is_session_editable()` and its RLS tests add the set-level 6 / 8-day
 * check.
 */
import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  declineSessionInvitation,
  leaveSession,
  removeSessionParticipant,
  updateSessionDetails,
} from "@/features/sessions/actions";
import { getSession } from "@/features/sessions/queries";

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

const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;
const EDIT_WINDOW_MILLISECONDS = 7 * DAY_MILLISECONDS;

const daysAgo = (days: number) =>
  new Date(Date.now() - days * DAY_MILLISECONDS);

const signInAs = async (user: TestUser) => {
  clerkServer.userId = user.id;
  clerkServer.token = await signSupabaseJwt(user);
};

/**
 * An owner's session completed `completedDaysAgo` days ago, with an
 * accepted member and an invited user (who never answered).
 */
const createCompletedSession = async (completedDaysAgo: number) => {
  const [owner, member, invitee] = await Promise.all([
    createUserWithProfile(),
    createUserWithProfile(),
    createUserWithProfile(),
  ]);
  const session = await createGymSession({
    owner,
    status: "completed",
    completedAt: daysAgo(completedDaysAgo),
    overrides: { title: "Leg day", location: "Gym+ Ozas" },
  });
  await Promise.all([
    addSessionParticipant({ session, user: member, inviteStatus: "accepted" }),
    addSessionParticipant({ session, user: invitee, inviteStatus: "invited" }),
  ]);
  return { owner, member, invitee, session };
};

const readSession = async (sessionId: string) => {
  const { data, error } = await createServiceClient()
    .from("gym_sessions")
    .select("status, title, location, completed_at, is_session_editable")
    .eq("id", sessionId)
    .single();
  if (error) throw error;
  return data;
};

const readInviteStatus = async (sessionId: string, user: TestUser) => {
  const { data, error } = await createServiceClient()
    .from("session_participants")
    .select("invite_status")
    .eq("session_id", sessionId)
    .eq("user_id", user.id)
    .single();
  if (error) throw error;
  return data.invite_status;
};

// `session_locked`'s DETAIL: when the window closed, ISO 8601 in UTC to the
// second (e.g. "2026-11-27T12:00:00Z").
const toWindowClosedDetail = (completedAt: string) =>
  `${new Date(new Date(completedAt).getTime() + EDIT_WINDOW_MILLISECONDS)
    .toISOString()
    .slice(0, 19)}Z`;

beforeEach(() => {
  clerkServer.userId = null;
  clerkServer.token = null;
  vi.mocked(refresh).mockClear();
  vi.stubEnv(
    "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
    "pk_test_Z3ltLXRyYWNrZXIuY2xlcmsuYWNjb3VudHMuZGV2JA",
  );
});

describe("is_session_editable", () => {
  it("is true while planned or active and within 7 days of completion, false after and when cancelled", async () => {
    const owner = await createUserWithProfile();
    const sessions = await Promise.all([
      createGymSession({ owner, status: "planned" }),
      createGymSession({ owner, status: "active" }),
      createGymSession({ owner, status: "completed" }),
      createGymSession({ owner, status: "completed", completedAt: daysAgo(6) }),
      createGymSession({ owner, status: "completed", completedAt: daysAgo(8) }),
      createGymSession({ owner, status: "cancelled" }),
    ]);
    const asOwner = await createClientAs(owner);

    // Through RLS as a member, the way the session page reads it.
    const { data, error } = await asOwner
      .from("gym_sessions")
      .select("id, is_session_editable")
      .in(
        "id",
        sessions.map(({ id }) => id),
      );

    expect(error).toBeNull();
    const editableById = new Map(
      data?.map((row) => [row.id, row.is_session_editable]),
    );
    expect(sessions.map(({ id }) => editableById.get(id))).toEqual([
      true,
      true,
      true,
      true,
      false,
      false,
    ]);
  });

  it("is the session page's isEditable", async () => {
    const [recent, old] = await Promise.all([
      createCompletedSession(6),
      createCompletedSession(8),
    ]);

    await signInAs(recent.member);
    expect((await getSession(recent.session.id))?.isEditable).toBe(true);
    await signInAs(old.member);
    expect(await getSession(old.session.id)).toMatchObject({
      status: "completed",
      isEditable: false,
    });
  });

  it("closes the window 7 days after completion", async () => {
    const { data, error } = await createServiceClient().rpc(
      "session_edit_window_closes_at",
      { session_completed_at: "2026-11-20T17:00:00Z" },
    );

    expect(error).toBeNull();
    expect(new Date(data ?? "").toISOString()).toBe("2026-11-27T17:00:00.000Z");
  });
});

describe("session details", () => {
  it("can be edited 6 days after completion and are LOCKED 8 days after", async () => {
    const [recent, old] = await Promise.all([
      createCompletedSession(6),
      createCompletedSession(8),
    ]);

    await signInAs(recent.owner);
    expect(
      await updateSessionDetails({
        sessionId: recent.session.id,
        title: "Leg day (fixed)",
        location: "Gym+ Ozas",
      }),
    ).toEqual({ ok: true, data: undefined });
    expect((await readSession(recent.session.id)).title).toBe(
      "Leg day (fixed)",
    );

    await signInAs(old.owner);
    expect(
      await updateSessionDetails({
        sessionId: old.session.id,
        title: "Leg day (fixed)",
        location: "",
      }),
    ).toEqual({ ok: false, error: "LOCKED" });
    expect(refresh).toHaveBeenCalled();
    expect(await readSession(old.session.id)).toMatchObject({
      status: "completed",
      title: "Leg day",
      location: "Gym+ Ozas",
    });
  });

  it("are refused by the database on a locked session, for the service role too", async () => {
    const { owner, session } = await createCompletedSession(8);
    const asOwner = await createClientAs(owner);

    const [ownerUpdate, serviceUpdate] = await Promise.all([
      asOwner
        .from("gym_sessions")
        .update({ location: "Elsewhere" })
        .eq("id", session.id),
      createServiceClient()
        .from("gym_sessions")
        .update({ scheduled_at: new Date().toISOString() })
        .eq("id", session.id),
    ]);

    for (const { error } of [ownerUpdate, serviceUpdate]) {
      expect(error).toMatchObject({
        code: "P0001",
        message: "session_locked",
        details: toWindowClosedDetail(session.completed_at ?? ""),
      });
    }
    expect(await readSession(session.id)).toMatchObject({
      location: "Gym+ Ozas",
      completed_at: session.completed_at,
      is_session_editable: false,
    });
  });
});

describe("who took part", () => {
  it("can still change 6 days after completion", async () => {
    const { owner, member, invitee, session } = await createCompletedSession(6);

    await signInAs(owner);
    expect(
      await removeSessionParticipant({
        sessionId: session.id,
        userId: invitee.id,
      }),
    ).toEqual({ ok: true, data: undefined });
    await signInAs(member);
    expect(await leaveSession({ sessionId: session.id })).toEqual({
      ok: true,
      data: undefined,
    });

    expect(await readInviteStatus(session.id, invitee)).toBe("removed");
    expect(await readInviteStatus(session.id, member)).toBe("left");
  });

  it("is LOCKED 8 days after completion: nobody leaves or is removed", async () => {
    const { owner, member, invitee, session } = await createCompletedSession(8);

    await signInAs(member);
    expect(await leaveSession({ sessionId: session.id })).toEqual({
      ok: false,
      error: "LOCKED",
    });
    await signInAs(owner);
    const removals = await Promise.all(
      [member, invitee].map((user) =>
        removeSessionParticipant({ sessionId: session.id, userId: user.id }),
      ),
    );
    expect(removals).toEqual([
      { ok: false, error: "LOCKED" },
      { ok: false, error: "LOCKED" },
    ]);

    const { error } = await createServiceClient()
      .from("session_participants")
      .update({ invite_status: "removed" })
      .eq("session_id", session.id)
      .eq("user_id", member.id);
    expect(error).toMatchObject({
      code: "P0001",
      message: "session_locked",
      details: toWindowClosedDetail(session.completed_at ?? ""),
    });
    expect(await readInviteStatus(session.id, member)).toBe("accepted");
    expect(await readInviteStatus(session.id, invitee)).toBe("invited");
  });

  it("still lets an invitee decline an invitation to a locked session", async () => {
    const { invitee, session } = await createCompletedSession(8);
    await signInAs(invitee);

    expect(await declineSessionInvitation({ sessionId: session.id })).toEqual({
      ok: true,
      data: undefined,
    });
    expect(await readInviteStatus(session.id, invitee)).toBe("declined");
  });

  it("can't change on a cancelled session (CONFLICT)", async () => {
    const [owner, member] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const session = await createGymSession({ owner, status: "cancelled" });
    await addSessionParticipant({
      session,
      user: member,
      inviteStatus: "accepted",
    });

    await signInAs(member);
    expect(await leaveSession({ sessionId: session.id })).toEqual({
      ok: false,
      error: "CONFLICT",
    });
    await signInAs(owner);
    expect(
      await removeSessionParticipant({
        sessionId: session.id,
        userId: member.id,
      }),
    ).toEqual({ ok: false, error: "CONFLICT" });
    expect(await readInviteStatus(session.id, member)).toBe("accepted");
  });
});
