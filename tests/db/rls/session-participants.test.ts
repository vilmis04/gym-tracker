/**
 * RLS, column privileges and invitation transitions of `session_participants`
 * (E07-T01): members and invitees see the participant list, nobody else; the
 * owner invites only buddies, only to planned / active sessions; only the
 * invitee accepts, declines or leaves; only the owner removes; the owner's
 * own row never changes. A buddy removal later changes nothing (E05-T04).
 */
import { describe, expect, it } from "vitest";

import type { TypedSupabaseClient } from "@/lib/supabase/types";
import type { Enums, Tables } from "@/types/database";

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
} from "../../helpers/supabase-auth";

const readParticipantsAsService = async (sessionId: string) => {
  const { data, error } = await createServiceClient()
    .from("session_participants")
    .select("*")
    .eq("session_id", sessionId)
    .order("created_at");
  if (error) throw error;
  return data;
};

const updateInviteStatusAs = async (
  actor: TestUser,
  participant: Pick<Tables<"session_participants">, "session_id" | "user_id">,
  inviteStatus: Enums<"session_invite_status">,
) =>
  (await createClientAs(actor))
    .from("session_participants")
    .update({ invite_status: inviteStatus })
    .eq("session_id", participant.session_id)
    .eq("user_id", participant.user_id)
    .select()
    .maybeSingle();

const createBuddies = (first: TestUser, second: TestUser) =>
  createBuddyConnection({
    requester: first,
    addressee: second,
    status: "accepted",
  });

describe("session_participants RLS and invitations", () => {
  it("lets the owner invite a buddy", async () => {
    const [owner, buddy] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const [session] = await Promise.all([
      createGymSession({ owner }),
      createBuddies(owner, buddy),
    ]);
    const asOwner = await createClientAs(owner);

    const { data, error } = await asOwner
      .from("session_participants")
      .insert({ session_id: session.id, user_id: buddy.id })
      .select()
      .single();

    expect(error).toBeNull();
    expect(data).toMatchObject({
      session_id: session.id,
      user_id: buddy.id,
      role: "participant",
      invite_status: "invited",
      invited_by: owner.id,
      responded_at: null,
    });
  });

  it("rejects inviting a user who isn't the owner's buddy", async () => {
    const [owner, stranger, requested, declined] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const [session] = await Promise.all([
      createGymSession({ owner }),
      createBuddyConnection({ requester: owner, addressee: requested }),
      createBuddyConnection({
        requester: owner,
        addressee: declined,
        status: "declined",
      }),
    ]);
    const asOwner = await createClientAs(owner);

    const results = await Promise.all(
      [stranger, requested, declined].map((user) =>
        asOwner
          .from("session_participants")
          .insert({ session_id: session.id, user_id: user.id }),
      ),
    );

    for (const { error } of results) {
      expect(error?.code).toBe("42501");
    }
    expect(await readParticipantsAsService(session.id)).toHaveLength(1);
  });

  it("lets only the owner invite, and only to a planned or active session", async () => {
    const [owner, member, membersBuddy, ownersBuddy] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const [session, completedSession, cancelledSession] = await Promise.all([
      createGymSession({ owner, status: "active" }),
      createGymSession({ owner, status: "completed" }),
      createGymSession({ owner, status: "cancelled" }),
      createBuddies(member, membersBuddy),
      createBuddies(owner, ownersBuddy),
    ]);
    await addSessionParticipant({
      session,
      user: member,
      inviteStatus: "accepted",
    });
    const [asOwner, asMember] = await Promise.all([
      createClientAs(owner),
      createClientAs(member),
    ]);

    const byMember = await asMember
      .from("session_participants")
      .insert({ session_id: session.id, user_id: membersBuddy.id });
    const toCompleted = await asOwner
      .from("session_participants")
      .insert({ session_id: completedSession.id, user_id: ownersBuddy.id });
    const toCancelled = await asOwner
      .from("session_participants")
      .insert({ session_id: cancelledSession.id, user_id: ownersBuddy.id });

    expect(byMember.error?.code).toBe("42501");
    expect(toCompleted.error?.code).toBe("42501");
    expect(toCancelled.error?.code).toBe("42501");
  });

  it("rejects invitations that are already answered or give another role", async () => {
    const [owner, buddy] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const [session] = await Promise.all([
      createGymSession({ owner }),
      createBuddies(owner, buddy),
    ]);
    const asOwner = await createClientAs(owner);

    const results = await Promise.all([
      asOwner.from("session_participants").insert({
        session_id: session.id,
        user_id: buddy.id,
        invite_status: "accepted",
      }),
      asOwner
        .from("session_participants")
        .insert({ session_id: session.id, user_id: buddy.id, role: "owner" }),
    ]);

    // No column grant for invite_status / role on insert.
    for (const { error } of results) {
      expect(error?.code).toBe("42501");
    }
  });

  it("shows the participant list to members and invitees only", async () => {
    const [owner, member, invitee, decliner, stranger] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const session = await createGymSession({ owner });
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
    ]);
    const readUserIdsAs = async (user: TestUser) => {
      const { data, error } = await (
        await createClientAs(user)
      )
        .from("session_participants")
        .select("user_id")
        .eq("session_id", session.id);
      if (error) throw error;
      return data.map((row) => row.user_id).toSorted();
    };
    const everyone = [owner, member, invitee, decliner]
      .map((user) => user.id)
      .toSorted();

    const [ownerView, memberView, inviteeView, declinerView, strangerView] =
      await Promise.all(
        [owner, member, invitee, decliner, stranger].map(readUserIdsAs),
      );

    expect(ownerView).toEqual(everyone);
    expect(memberView).toEqual(everyone);
    expect(inviteeView).toEqual(everyone);
    // Only their own row, to know what happened.
    expect(declinerView).toEqual([decliner.id]);
    expect(strangerView).toEqual([]);
  });

  it.each(["accepted", "declined"] as const)(
    "lets the invitee answer %s and records when",
    async (inviteStatus) => {
      const [owner, invitee] = await Promise.all([
        createUserWithProfile(),
        createUserWithProfile(),
      ]);
      const session = await createGymSession({ owner });
      const participant = await addSessionParticipant({
        session,
        user: invitee,
      });

      const { data, error } = await updateInviteStatusAs(
        invitee,
        participant,
        inviteStatus,
      );

      expect(error).toBeNull();
      expect(data?.invite_status).toBe(inviteStatus);
      expect(data?.responded_at).not.toBeNull();
    },
  );

  it("doesn't let the owner or another participant answer for the invitee", async () => {
    const [owner, invitee, member] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const session = await createGymSession({ owner });
    const [participant] = await Promise.all([
      addSessionParticipant({ session, user: invitee }),
      addSessionParticipant({
        session,
        user: member,
        inviteStatus: "accepted",
      }),
    ]);

    const byOwner = await updateInviteStatusAs(owner, participant, "accepted");
    const byMember = await updateInviteStatusAs(
      member,
      participant,
      "declined",
    );

    expect(byOwner.error).toMatchObject({
      code: "42501",
      message: "session_invitation_response_invitee_only",
    });
    // The member passes no update policy for someone else's row.
    expect(byMember).toMatchObject({ error: null, data: null });
    expect(
      (await readParticipantsAsService(session.id)).find(
        (row) => row.user_id === invitee.id,
      )?.invite_status,
    ).toBe("invited");
  });

  it("lets a participant leave, after which they no longer see the session", async () => {
    const [owner, member] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const session = await createGymSession({ owner, status: "active" });
    const participant = await addSessionParticipant({
      session,
      user: member,
      inviteStatus: "accepted",
    });
    const asMember = await createClientAs(member);

    const { data, error } = await updateInviteStatusAs(
      member,
      participant,
      "left",
    );
    const sessions = await asMember.from("gym_sessions").select("id");

    expect(error).toBeNull();
    expect(data?.invite_status).toBe("left");
    expect(sessions.data).toEqual([]);
  });

  it.each(["invited", "accepted"] as const)(
    "lets only the owner remove an %s participant",
    async (inviteStatus) => {
      const [owner, target, member] = await Promise.all([
        createUserWithProfile(),
        createUserWithProfile(),
        createUserWithProfile(),
      ]);
      const session = await createGymSession({ owner, status: "active" });
      const [participant] = await Promise.all([
        addSessionParticipant({ session, user: target, inviteStatus }),
        addSessionParticipant({
          session,
          user: member,
          inviteStatus: "accepted",
        }),
      ]);

      const byMember = await updateInviteStatusAs(
        member,
        participant,
        "removed",
      );
      const bySelf = await updateInviteStatusAs(target, participant, "removed");
      const byOwner = await updateInviteStatusAs(owner, participant, "removed");
      const targetSessions = await (
        await createClientAs(target)
      )
        .from("gym_sessions")
        .select("id");

      expect(byMember).toMatchObject({ error: null, data: null });
      expect(bySelf.error).toMatchObject({
        code: "42501",
        message: "session_participant_removal_owner_only",
      });
      expect(byOwner.error).toBeNull();
      expect(byOwner.data?.invite_status).toBe("removed");
      expect(byOwner.data?.responded_at).not.toBeNull();
      expect(targetSessions.data).toEqual([]);
    },
  );

  it.each([
    ["declined", "accepted"],
    ["left", "accepted"],
    ["removed", "accepted"],
    ["accepted", "declined"],
    ["accepted", "invited"],
  ] as const)(
    "rejects %s → %s with a clear error",
    async (fromStatus, toStatus) => {
      const [owner, user] = await Promise.all([
        createUserWithProfile(),
        createUserWithProfile(),
      ]);
      const session = await createGymSession({ owner });
      const participant = await addSessionParticipant({
        session,
        user,
        inviteStatus: fromStatus,
      });

      const { error } = await updateInviteStatusAs(user, participant, toStatus);

      expect(error).toMatchObject({
        code: "23514",
        message: "session_invite_status_transition_invalid",
        details: `An invitation can't go from ${fromStatus} to ${toStatus}.`,
      });
    },
  );

  it("doesn't let the owner leave or be removed", async () => {
    const owner = await createUserWithProfile();
    const session = await createGymSession({ owner, status: "active" });
    const ownerRow = { session_id: session.id, user_id: owner.id };

    const left = await updateInviteStatusAs(owner, ownerRow, "left");
    const removed = await updateInviteStatusAs(owner, ownerRow, "removed");

    expect(left.error).toMatchObject({
      code: "23514",
      message: "session_owner_cannot_leave",
    });
    expect(removed.error).toMatchObject({
      code: "23514",
      message: "session_owner_cannot_leave",
    });
  });

  it("lets users change only invite_status and never delete", async () => {
    const [owner, member, other] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const session = await createGymSession({ owner });
    const participant = await addSessionParticipant({
      session,
      user: member,
      inviteStatus: "accepted",
    });
    const [asOwner, asMember] = await Promise.all([
      createClientAs(owner),
      createClientAs(member),
    ]);

    const results = await Promise.all([
      asMember
        .from("session_participants")
        .update({ role: "owner" })
        .eq("session_id", session.id)
        .eq("user_id", member.id),
      asMember
        .from("session_participants")
        .update({ responded_at: null })
        .eq("session_id", session.id)
        .eq("user_id", member.id),
      asOwner
        .from("session_participants")
        .update({ user_id: other.id })
        .eq("session_id", session.id)
        .eq("user_id", member.id),
      asOwner
        .from("session_participants")
        .delete()
        .eq("session_id", session.id)
        .eq("user_id", member.id),
    ]);

    for (const { error } of results) {
      expect(error?.code).toBe("42501");
    }
    expect(
      (await readParticipantsAsService(session.id)).find(
        (row) => row.user_id === member.id,
      ),
    ).toEqual(participant);
  });

  it("keeps a shared completed session for both users after a buddy removal", async () => {
    const [alice, bob] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const connection = await createBuddies(alice, bob);
    const [asAlice, asBob] = await Promise.all([
      createClientAs(alice),
      createClientAs(bob),
    ]);
    // The real flow: Alice creates and invites, Bob accepts, they complete.
    const { data: session, error: createError } = await asAlice
      .from("gym_sessions")
      .insert({ status: "active" })
      .select()
      .single();
    if (createError) throw createError;
    const invite = await asAlice
      .from("session_participants")
      .insert({ session_id: session.id, user_id: bob.id })
      .select()
      .single();
    if (invite.error) throw invite.error;
    const accept = await updateInviteStatusAs(bob, invite.data, "accepted");
    if (accept.error) throw accept.error;
    const complete = await asBob
      .from("gym_sessions")
      .update({ status: "completed" })
      .eq("id", session.id)
      .select()
      .single();
    if (complete.error) throw complete.error;
    const participantsBefore = await readParticipantsAsService(session.id);

    const removal = await asAlice
      .from("buddy_connections")
      .delete()
      .eq("id", connection.id)
      .select("id");
    const readAs = async (client: TypedSupabaseClient) => {
      const [sessions, participants, profiles] = await Promise.all([
        client.from("gym_sessions").select("*"),
        client
          .from("session_participants")
          .select("*")
          .eq("session_id", session.id)
          .order("created_at"),
        client.from("profiles").select("id").order("id"),
      ]);
      return {
        sessions: sessions.data,
        participants: participants.data,
        profileIds: profiles.data?.map((profile) => profile.id),
      };
    };
    const [aliceView, bobView] = await Promise.all([
      readAs(asAlice),
      readAs(asBob),
    ]);

    // E08 adds sets; their RLS tests repeat this check for session_sets.
    expect(removal.data).toEqual([{ id: connection.id }]);
    const expectedView = {
      sessions: [complete.data],
      participants: participantsBefore,
      profileIds: [alice.id, bob.id].toSorted(),
    };
    expect(aliceView).toEqual(expectedView);
    expect(bobView).toEqual(expectedView);
  });

  it("answers is_session_member for members, and only to those who can see the session", async () => {
    const [owner, member, invitee, stranger] = await Promise.all([
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
      createUserWithProfile(),
    ]);
    const session = await createGymSession({ owner });
    await Promise.all([
      addSessionParticipant({
        session,
        user: member,
        inviteStatus: "accepted",
      }),
      addSessionParticipant({ session, user: invitee }),
    ]);
    const askAs = async (asker: TestUser, user: TestUser) => {
      const { data, error } = await (
        await createClientAs(asker)
      ).rpc("is_session_member", {
        target_session_id: session.id,
        target_user_id: user.id,
      });
      if (error) throw error;
      return data;
    };

    const answers = await Promise.all([
      askAs(owner, owner),
      askAs(owner, member),
      askAs(owner, invitee),
      askAs(invitee, member),
      askAs(stranger, member),
      askAs(stranger, stranger),
    ]);
    const asService = await createServiceClient().rpc("is_session_member", {
      target_session_id: session.id,
      target_user_id: member.id,
    });

    expect(answers).toEqual([true, true, false, true, false, false]);
    expect(asService.data).toBe(true);
  });

  it("gives signed-out (anon) requests nothing", async () => {
    const owner = await createUserWithProfile();
    const session = await createGymSession({ owner });
    const anon = createAnonClient();

    const select = await anon.from("session_participants").select("user_id");
    const member = await anon.rpc("is_session_member", {
      target_session_id: session.id,
      target_user_id: owner.id,
    });

    expect(select.error?.code).toBe("42501");
    expect(member.error?.code).toBe("42501");
  });
});
