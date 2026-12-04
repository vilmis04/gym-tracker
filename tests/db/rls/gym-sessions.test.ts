/**
 * RLS, column privileges and the lifecycle of `gym_sessions` (E07-T01): a
 * new session gets its owner as an accepted participant; members and invited
 * users see it, nobody else; status moves only along planned → active |
 * cancelled, active → completed | cancelled, completed → active (within the
 * 7-day edit window), with `started_at` / `completed_at` set by the database;
 * any member changes the status, only the owner cancels or edits details.
 */
import { describe, expect, it } from "vitest";

import type { Enums, Tables, TablesInsert } from "@/types/database";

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
} from "../../helpers/supabase-auth";

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

const readSessionAsService = async (sessionId: string) => {
  const { data, error } = await createServiceClient()
    .from("gym_sessions")
    .select("*")
    .eq("id", sessionId)
    .single();
  if (error) throw error;
  return data;
};

const updateStatusAs = async (
  user: TestUser,
  session: Pick<Tables<"gym_sessions">, "id">,
  status: Enums<"gym_session_status">,
) =>
  (await createClientAs(user))
    .from("gym_sessions")
    .update({ status })
    .eq("id", session.id)
    .select()
    .maybeSingle();

const daysAgo = (days: number) =>
  new Date(Date.now() - days * DAY_IN_MILLISECONDS);

describe("gym_sessions RLS and lifecycle", () => {
  it("adds the owner as an accepted participant when a session is created", async () => {
    const alice = await createUserWithProfile();
    const asAlice = await createClientAs(alice);

    const { data: session, error } = await asAlice
      .from("gym_sessions")
      .insert({ title: "Tuesday session", location: "Downtown gym" })
      .select()
      .single();
    const participants = await asAlice
      .from("session_participants")
      .select("user_id, role, invite_status, invited_by, responded_at")
      .eq("session_id", session?.id ?? "");

    expect(error).toBeNull();
    expect(session).toMatchObject({
      owner_id: alice.id,
      status: "planned",
      started_at: null,
      completed_at: null,
    });
    expect(participants.data).toEqual([
      {
        user_id: alice.id,
        role: "owner",
        invite_status: "accepted",
        invited_by: null,
        responded_at: expect.any(String),
      },
    ]);
  });

  it("sets started_at for a session started right away", async () => {
    const alice = await createUserWithProfile();
    const asAlice = await createClientAs(alice);
    const before = Date.now();

    const { data, error } = await asAlice
      .from("gym_sessions")
      .insert({ status: "active" })
      .select()
      .single();

    expect(error).toBeNull();
    expect(data?.status).toBe("active");
    expect(new Date(data?.started_at ?? 0).getTime()).toBeGreaterThanOrEqual(
      before - 1000,
    );
    expect(data?.completed_at).toBeNull();
  });

  it("rejects sessions for someone else, already finished ones and set timestamps", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const asAlice = await createClientAs(alice);

    const forBob = await asAlice
      .from("gym_sessions")
      .insert({ owner_id: bob.id });
    const completed = await asAlice
      .from("gym_sessions")
      .insert({ status: "completed" });
    const backdated = await asAlice
      .from("gym_sessions")
      .insert({ status: "active", started_at: "2020-01-01T00:00:00Z" });

    expect(forBob.error?.code).toBe("42501");
    expect(completed.error).toMatchObject({
      code: "23514",
      message: "session_initial_status_invalid",
    });
    // No column grant for started_at.
    expect(backdated.error?.code).toBe("42501");
    const { data } = await createServiceClient()
      .from("gym_sessions")
      .select("id");
    expect(data).toEqual([]);
  });

  it("shows a session to its members and invitees only", async () => {
    const [owner, member, invitee, decliner, leaver, removed, stranger] =
      await Promise.all([
        createUserWithProfile(),
        createUserWithProfile(),
        createUserWithProfile(),
        createUserWithProfile(),
        createUserWithProfile(),
        createUserWithProfile(),
        createUserWithProfile(),
      ]);
    const session = await createGymSession({ owner, status: "active" });
    await Promise.all([
      addSessionParticipant({
        session,
        user: member,
        inviteStatus: "accepted",
      }),
      addSessionParticipant({ session, user: invitee }),
      addSessionParticipant({
        session,
        user: decliner,
        inviteStatus: "declined",
      }),
      addSessionParticipant({ session, user: leaver, inviteStatus: "left" }),
      addSessionParticipant({
        session,
        user: removed,
        inviteStatus: "removed",
      }),
    ]);
    const readSessionIdsAs = async (user: TestUser) => {
      const { data, error } = await (
        await createClientAs(user)
      )
        .from("gym_sessions")
        .select("id");
      if (error) throw error;
      return data.map((row) => row.id);
    };

    const views = await Promise.all(
      [owner, member, invitee, decliner, leaver, removed, stranger].map(
        readSessionIdsAs,
      ),
    );

    expect(views).toEqual([
      [session.id],
      [session.id],
      [session.id],
      [],
      [],
      [],
      [],
    ]);
  });

  it("moves along the allowed transitions and records when", async () => {
    const alice = await createUserWithProfile();
    const session = await createGymSession({ owner: alice });

    const started = await updateStatusAs(alice, session, "active");
    const completed = await updateStatusAs(alice, session, "completed");
    const reopened = await updateStatusAs(alice, session, "active");
    const cancelled = await updateStatusAs(alice, session, "cancelled");

    expect(started.error).toBeNull();
    expect(started.data?.started_at).not.toBeNull();
    expect(started.data?.completed_at).toBeNull();
    expect(completed.error).toBeNull();
    expect(completed.data?.completed_at).not.toBeNull();
    expect(completed.data?.started_at).toBe(started.data?.started_at);
    expect(reopened.error).toBeNull();
    expect(reopened.data).toMatchObject({
      status: "active",
      started_at: started.data?.started_at,
      completed_at: null,
    });
    // Cancelled while active: keeps when it started.
    expect(cancelled.error).toBeNull();
    expect(cancelled.data).toMatchObject({
      status: "cancelled",
      started_at: started.data?.started_at,
      completed_at: null,
    });
  });

  it("lets a planned session be cancelled before it starts", async () => {
    const alice = await createUserWithProfile();
    const session = await createGymSession({ owner: alice });

    const { data, error } = await updateStatusAs(alice, session, "cancelled");

    expect(error).toBeNull();
    expect(data).toMatchObject({ status: "cancelled", started_at: null });
  });

  it.each([
    ["completed", "planned"],
    ["completed", "cancelled"],
    ["cancelled", "active"],
    ["cancelled", "planned"],
    ["planned", "completed"],
    ["active", "planned"],
  ] as const)(
    "rejects %s → %s with a clear error",
    async (fromStatus, toStatus) => {
      const alice = await createUserWithProfile();
      const session = await createGymSession({
        owner: alice,
        status: fromStatus,
      });

      const { error } = await updateStatusAs(alice, session, toStatus);

      expect(error).toMatchObject({
        code: "23514",
        message: "session_status_transition_invalid",
        details: `A session can't go from ${fromStatus} to ${toStatus}.`,
      });
      expect(error?.hint).toContain("completed → active within 7 days");
      expect((await readSessionAsService(session.id)).status).toBe(fromStatus);
    },
  );

  it("reopens a completed session within the 7-day edit window only", async () => {
    const alice = await createUserWithProfile();
    const completedAt = daysAgo(8);
    const [recent, old] = await Promise.all([
      createGymSession({
        owner: alice,
        status: "completed",
        completedAt: daysAgo(6),
      }),
      createGymSession({ owner: alice, status: "completed", completedAt }),
    ]);

    const reopenRecent = await updateStatusAs(alice, recent, "active");
    const reopenOld = await updateStatusAs(alice, old, "active");

    expect(reopenRecent.error).toBeNull();
    expect(reopenRecent.data?.status).toBe("active");
    expect(reopenOld.error).toMatchObject({
      code: "P0001",
      message: "session_locked",
      // When the window closed, to the second.
      details: `${new Date(completedAt.getTime() + 7 * DAY_IN_MILLISECONDS)
        .toISOString()
        .slice(0, 19)}Z`,
    });
    expect((await readSessionAsService(old.id)).status).toBe("completed");
  });

  it("lets any member change the status, but only the owner cancel or edit details", async () => {
    const [owner, member] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const session = await createGymSession({ owner });
    await addSessionParticipant({
      session,
      user: member,
      inviteStatus: "accepted",
    });
    const [asOwner, asMember] = await Promise.all([
      createClientAs(owner),
      createClientAs(member),
    ]);

    const started = await updateStatusAs(member, session, "active");
    const renamedByMember = await asMember
      .from("gym_sessions")
      .update({ title: "My session" })
      .eq("id", session.id);
    const cancelledByMember = await updateStatusAs(
      member,
      session,
      "cancelled",
    );
    const completed = await updateStatusAs(member, session, "completed");
    const renamedByOwner = await asOwner
      .from("gym_sessions")
      .update({ title: "Leg day", location: "Old town gym" })
      .eq("id", session.id)
      .select("title, location")
      .single();

    expect(started.error).toBeNull();
    expect(started.data?.status).toBe("active");
    expect(renamedByMember.error).toMatchObject({
      code: "42501",
      message: "session_details_owner_only",
    });
    expect(cancelledByMember.error).toMatchObject({
      code: "42501",
      message: "session_cancel_owner_only",
    });
    expect(completed.error).toBeNull();
    expect(completed.data?.status).toBe("completed");
    expect(renamedByOwner.error).toBeNull();
    expect(renamedByOwner.data).toEqual({
      title: "Leg day",
      location: "Old town gym",
    });
  });

  it("doesn't let invitees or strangers change a session", async () => {
    const [owner, invitee, stranger] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const session = await createGymSession({ owner });
    await addSessionParticipant({ session, user: invitee });

    const byInvitee = await updateStatusAs(invitee, session, "active");
    const byStranger = await updateStatusAs(stranger, session, "active");

    // Neither passes the update policy: nothing matches, nothing changes.
    expect(byInvitee).toMatchObject({ error: null, data: null });
    expect(byStranger).toMatchObject({ error: null, data: null });
    expect((await readSessionAsService(session.id)).status).toBe("planned");
  });

  it("lets users change only the title, time, location and status", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const session = await createGymSession({ owner: alice, status: "active" });
    const asAlice = await createClientAs(alice);

    const results = await Promise.all([
      asAlice
        .from("gym_sessions")
        .update({ started_at: "2020-01-01T00:00:00Z" })
        .eq("id", session.id),
      asAlice
        .from("gym_sessions")
        .update({ completed_at: "2020-01-01T00:00:00Z" })
        .eq("id", session.id),
      asAlice
        .from("gym_sessions")
        .update({ owner_id: bob.id })
        .eq("id", session.id),
      asAlice.from("gym_sessions").delete().eq("id", session.id),
    ]);

    for (const { error } of results) {
      expect(error?.code).toBe("42501");
    }
    expect(await readSessionAsService(session.id)).toEqual(session);
  });

  it("rejects titles and locations that are blank, untrimmed or too long", async () => {
    const alice = await createUserWithProfile();
    const asAlice = await createClientAs(alice);

    const results = await Promise.all(
      [
        { title: "" },
        { title: " Leg day" },
        { title: "x".repeat(101) },
        { location: "   " },
        { location: "x".repeat(101) },
      ].map((values: TablesInsert<"gym_sessions">) =>
        asAlice.from("gym_sessions").insert(values),
      ),
    );

    for (const { error } of results) {
      expect(error?.code).toBe("23514");
    }
  });

  it("gives signed-out (anon) requests nothing", async () => {
    const alice = await createUserWithProfile();
    await createGymSession({ owner: alice });
    const anon = createAnonClient();

    const select = await anon.from("gym_sessions").select("id");
    const insert = await anon
      .from("gym_sessions")
      .insert({ owner_id: alice.id });

    expect(select.error?.code).toBe("42501");
    expect(insert.error?.code).toBe("42501");
  });

  it("answers the edit window check for E07-T06", async () => {
    const asService = createServiceClient();

    const [recent, old] = await Promise.all([
      asService.rpc("is_within_session_edit_window", {
        session_completed_at: daysAgo(6).toISOString(),
      }),
      asService.rpc("is_within_session_edit_window", {
        session_completed_at: daysAgo(8).toISOString(),
      }),
    ]);

    expect(recent.data).toBe(true);
    expect(old.data).toBe(false);
  });
});
