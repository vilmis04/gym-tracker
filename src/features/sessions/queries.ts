import "server-only";

import { z } from "zod";

import { getSignedInUserId } from "@/lib/auth/get-signed-in-user-id";
import { createServerClient } from "@/lib/supabase/server";

import {
  activeSessionRowSchema,
  ownInviteStatusRowSchema,
  SESSION_HISTORY_PAGE_SIZE,
  sessionCompanionRowSchema,
  sessionDetailsRowSchema,
  sessionHistoryRowSchema,
  sessionIdSchema,
  sessionInvitationRowSchema,
  sessionLocationRowSchema,
  upcomingSessionRowSchema,
} from "./schemas";

import type {
  ActiveSession,
  SessionCompanions,
  SessionDetails,
  SessionHistoryCursor,
  SessionHistoryPage,
  SessionInvitation,
  SessionInviteStatus,
  SessionListItem,
  SessionWithCompanions,
} from "./sessions.types";

// Lists go through the user's own `session_participants` rows (indexed by
// `user_id`) joined to the session, not through `gym_sessions`, whose select
// policy calls `can_view_session()` per row (E07-T01).

/**
 * The signed-in user's active session (they are an accepted participant),
 * for the New session form's warning (E07-T02) and Home (E07-T07); the
 * latest started if there are several (creating another is allowed, only
 * warned about). `null` when there is none or signed out.
 *
 * @throws {Error} When Supabase fails or a row has an unexpected shape.
 */
export async function getActiveSession(): Promise<ActiveSession | null> {
  const userId = await getSignedInUserId();
  if (!userId) return null;

  const { data, error } = await createServerClient()
    .from("session_participants")
    .select(
      "session:gym_sessions!inner(id, title, status, scheduled_at, started_at, location)",
    )
    .eq("user_id", userId)
    .eq("invite_status", "accepted")
    .eq("session.status", "active");
  if (error)
    throw new Error("Could not read the active session", { cause: error });

  const sessions = z.array(activeSessionRowSchema).parse(data);
  return sessions.reduce<ActiveSession | null>(
    (latest, session) =>
      latest === null || (session.startedAt ?? "") > (latest.startedAt ?? "")
        ? session
        : latest,
    null,
  );
}

/**
 * Up to `RECENT_LOCATION_COUNT` different locations of the sessions the
 * signed-in user took part in, most recently joined first, for the New
 * session form's suggestions (E07-T02). Case and spacing variants of one
 * place count once (the first spelling wins). Empty when signed out.
 *
 * @throws {Error} When Supabase fails or a row has an unexpected shape.
 */
export async function listRecentLocations(): Promise<string[]> {
  const userId = await getSignedInUserId();
  if (!userId) return [];

  const { data, error } = await createServerClient()
    .from("session_participants")
    .select("session:gym_sessions!inner(location)")
    .eq("user_id", userId)
    .eq("invite_status", "accepted")
    .not("session.location", "is", null)
    .order("created_at", { ascending: false })
    .limit(RECENT_LOCATION_SCAN_LIMIT);
  if (error)
    throw new Error("Could not read recent locations", { cause: error });

  const locationsByKey = new Map<string, string>();
  for (const row of z.array(sessionLocationRowSchema).parse(data)) {
    const { location } = row.session;
    const key = location.toLocaleLowerCase();
    if (!locationsByKey.has(key)) locationsByKey.set(key, location);
    if (locationsByKey.size === RECENT_LOCATION_COUNT) break;
  }
  return [...locationsByKey.values()];
}

/**
 * A session with its participants for the session page (E07-T02; E07-T05
 * builds on it), and how the signed-in user takes part (`viewer`: invited
 * users see a preview with Accept / Decline, E07-T04). Everyone reads it
 * fresh on each render, so status changes by others show after a refresh
 * (live updates: E08-T07). `null` when the id is
 * malformed, the session doesn't exist, the user can't see it (RLS: only
 * accepted and invited participants) or is signed out.
 *
 * The owner sees everyone they invited with their answer (going, invited,
 * declined, left, removed); everyone else sees who is going or invited.
 * Order: the owner, then going, invited and the rest, each in the order
 * they were invited.
 *
 * @throws {Error} When Supabase fails or the row has an unexpected shape.
 */
export async function getSession(
  sessionId: string,
): Promise<SessionDetails | null> {
  const parsedSessionId = sessionIdSchema.safeParse(sessionId);
  if (!parsedSessionId.success) return null;
  const userId = await getSignedInUserId();
  if (!userId) return null;

  const { data, error } = await createServerClient()
    .from("gym_sessions")
    .select(
      `id, title, status, scheduled_at, started_at, completed_at, is_session_editable, location, owner_id,
      participants:session_participants(role, invite_status, created_at,
        profile:profiles!session_participants_user_id_fkey(id, display_name, avatar_url),
        inviter:profiles!session_participants_invited_by_fkey(display_name))`,
    )
    .eq("id", parsedSessionId.data)
    .order("role", { referencedTable: "participants" })
    .order("created_at", { referencedTable: "participants" })
    .maybeSingle();
  if (error) throw new Error("Could not read the session", { cause: error });
  if (!data) return null;

  const { participants, ...session } = sessionDetailsRowSchema.parse(data);
  const viewer = participants.find(
    (participant) => participant.user.id === userId,
  );
  // RLS shows the session only to its accepted and invited participants.
  if (
    viewer === undefined ||
    (viewer.inviteStatus !== "accepted" && viewer.inviteStatus !== "invited")
  )
    return null;

  const isOwner = session.ownerId === userId;
  return {
    ...session,
    viewer: {
      userId,
      inviteStatus: viewer.inviteStatus,
      isOwner,
      inviterName: viewer.inviterName,
    },
    participants: participants
      .filter(
        ({ inviteStatus }) =>
          isOwner || VISIBLE_TO_PARTICIPANTS.has(inviteStatus),
      )
      .toSorted(
        (first, second) =>
          PARTICIPANT_ORDER[first.inviteStatus] -
          PARTICIPANT_ORDER[second.inviteStatus],
      )
      .map(({ role, inviteStatus, user }) => ({ role, inviteStatus, user })),
  };
}

/**
 * The signed-in user's answer to an invitation to a session they can no
 * longer see (declined, left or removed: RLS still shows them their own
 * participant row), so the session page can send them back to the Sessions
 * page instead of a 404 (E07-T04). `null` when they were never on it, the id
 * is malformed or signed out.
 *
 * @throws {Error} When Supabase fails or the row has an unexpected shape.
 */
export async function getOwnInviteStatus(
  sessionId: string,
): Promise<SessionInviteStatus | null> {
  const parsedSessionId = sessionIdSchema.safeParse(sessionId);
  if (!parsedSessionId.success) return null;
  const userId = await getSignedInUserId();
  if (!userId) return null;

  const { data, error } = await createServerClient()
    .from("session_participants")
    .select("invite_status")
    .eq("session_id", parsedSessionId.data)
    .eq("user_id", userId)
    .maybeSingle();
  if (error)
    throw new Error("Could not read the session participation", {
      cause: error,
    });
  if (!data) return null;
  return ownInviteStatusRowSchema.parse(data).inviteStatus;
}

/**
 * The Sessions page's Upcoming tab (E07-T03): the sessions the signed-in
 * user has joined (accepted, organizer included) that are running or
 * planned, with who else is on them. Active sessions come first (the latest
 * started on top), then planned ones by time, soonest first. Empty when
 * signed out.
 *
 * @throws {Error} When Supabase fails or a row has an unexpected shape.
 */
export async function listUpcomingSessions(): Promise<SessionWithCompanions[]> {
  const userId = await getSignedInUserId();
  if (!userId) return [];

  const { data, error } = await createServerClient()
    .from("session_participants")
    .select(
      "session:gym_sessions!inner(id, title, status, scheduled_at, started_at)",
    )
    .eq("user_id", userId)
    .eq("invite_status", "accepted")
    .in("session.status", ["active", "planned"]);
  if (error)
    throw new Error("Could not read upcoming sessions", { cause: error });

  const sessions = z
    .array(upcomingSessionRowSchema)
    .parse(data)
    .toSorted(compareUpcomingSessions);
  return addCompanions(sessions, userId);
}

/**
 * The Sessions page's Invitations tab (E07-T03): the signed-in user's
 * pending invitations to sessions that are still planned or running, the
 * newest invitation first, with who invited them. An invitation to a
 * session that was completed or cancelled before they answered isn't
 * listed (or counted). Empty when signed out.
 *
 * @throws {Error} When Supabase fails or a row has an unexpected shape.
 */
export async function listSessionInvitations(): Promise<SessionInvitation[]> {
  const userId = await getSignedInUserId();
  if (!userId) return [];

  const { data, error } = await selectPendingInvitations(
    userId,
    `created_at,
    inviter:profiles!session_participants_invited_by_fkey(display_name),
    session:gym_sessions!inner(id, title, status, scheduled_at, started_at)`,
  ).order("created_at", { ascending: false });
  if (error)
    throw new Error("Could not read session invitations", { cause: error });

  return z.array(sessionInvitationRowSchema).parse(data);
}

/**
 * How many invitations the Invitations tab lists (its label, "Invitations
 * · 2", and Home's pending row, E07-T07): the same filter as
 * `listSessionInvitations()`, counted by the database. 0 when signed out.
 *
 * @throws {Error} When Supabase fails.
 */
export async function countPendingSessionInvitations(): Promise<number> {
  const userId = await getSignedInUserId();
  if (!userId) return 0;

  const { count, error } = await selectPendingInvitations(
    userId,
    "session:gym_sessions!inner(status)",
    { count: "exact", head: true },
  );
  if (error)
    throw new Error("Could not count session invitations", { cause: error });
  return count ?? 0;
}

/**
 * How many sessions the signed-in user has completed (they had joined; the
 * completed rows of the History tab), for Home's onboarding (E07-T07): shown
 * until the first one. 0 when signed out. Counted in the database.
 *
 * @throws {Error} When Supabase fails.
 */
export async function countCompletedSessions(): Promise<number> {
  const userId = await getSignedInUserId();
  if (!userId) return 0;

  const { count, error } = await createServerClient()
    .from("session_participants")
    .select("session:gym_sessions!inner(status)", {
      count: "exact",
      head: true,
    })
    .eq("user_id", userId)
    .eq("invite_status", "accepted")
    .eq("session.status", "completed");
  if (error)
    throw new Error("Could not count completed sessions", { cause: error });
  return count ?? 0;
}

/**
 * A page of the Sessions page's History tab (E07-T03): the signed-in user's
 * completed and cancelled sessions (they had joined), newest first, with who
 * else was there; `SESSION_HISTORY_PAGE_SIZE` per page. Pass the previous
 * page's `nextCursor` for the next one (`null` when there is no more). The
 * `list_session_history` RPC orders by start time (planned time for
 * sessions cancelled before starting) and id, so pages never overlap.
 * An empty page when signed out.
 *
 * @throws {Error} When Supabase fails or a row has an unexpected shape.
 */
export async function listSessionHistory(
  cursor?: SessionHistoryCursor,
): Promise<SessionHistoryPage> {
  const userId = await getSignedInUserId();
  if (!userId) return { sessions: [], nextCursor: null };

  // One more than a page tells whether another page follows.
  const { data, error } = await createServerClient().rpc(
    "list_session_history",
    {
      before_happened_at: cursor?.happenedAt,
      before_session_id: cursor?.sessionId,
      page_size: SESSION_HISTORY_PAGE_SIZE + 1,
    },
  );
  if (error)
    throw new Error("Could not read the session history", { cause: error });

  const rows = z.array(sessionHistoryRowSchema).parse(data);
  const pageRows = rows.slice(0, SESSION_HISTORY_PAGE_SIZE);
  const lastRow = pageRows.at(-1);
  const sessions = await addCompanions(pageRows, userId);
  return {
    sessions,
    nextCursor:
      rows.length > SESSION_HISTORY_PAGE_SIZE && lastRow !== undefined
        ? { happenedAt: lastRow.happenedAt, sessionId: lastRow.id }
        : null,
  };
}

// Statuses everyone on the session sees; the owner sees all of them.
const VISIBLE_TO_PARTICIPANTS: ReadonlySet<SessionInviteStatus> = new Set([
  "accepted",
  "invited",
]);

// The owner (accepted) first by the query's order, then going, invited and
// those who aren't coming.
const PARTICIPANT_ORDER = {
  accepted: 0,
  invited: 1,
  declined: 2,
  left: 3,
  removed: 4,
} as const satisfies Record<SessionInviteStatus, number>;

const RECENT_LOCATION_COUNT = 5;

// Enough rows to find a handful of different places among repeated ones.
const RECENT_LOCATION_SCAN_LIMIT = 50;

// Shared by the Invitations list and its count, so they always agree.
const selectPendingInvitations = (
  userId: string,
  columns: string,
  options?: { count: "exact"; head: true },
) =>
  createServerClient()
    .from("session_participants")
    .select(columns, options)
    .eq("user_id", userId)
    .eq("invite_status", "invited")
    .in("session.status", ["planned", "active"]);

// Active first (latest started on top), then planned by time; the id keeps
// sessions at the same time in a stable order.
const compareUpcomingSessions = (
  first: SessionListItem,
  second: SessionListItem,
): number => {
  if (first.status !== second.status) return first.status === "active" ? -1 : 1;
  const byTime =
    first.status === "active"
      ? (second.startedAt ?? "").localeCompare(first.startedAt ?? "")
      : first.scheduledAt.localeCompare(second.scheduledAt);
  return byTime === 0 ? first.id.localeCompare(second.id) : byTime;
};

/**
 * Adds who else is on each session (`SessionCompanions`): one read of the
 * participant lists of all of them, never one per row. The organizer comes
 * first, then people in the order they were invited. Invitees who haven't
 * answered are counted; declined, left and removed people aren't listed.
 */
const addCompanions = async <Session extends SessionListItem>(
  sessions: readonly Session[],
  userId: string,
): Promise<(Session & { companions: SessionCompanions })[]> => {
  if (sessions.length === 0) return [];

  const { data, error } = await createServerClient()
    .from("session_participants")
    .select(
      `session_id, invite_status,
      profile:profiles!session_participants_user_id_fkey(id, display_name, avatar_url)`,
    )
    .in(
      "session_id",
      sessions.map((session) => session.id),
    )
    .neq("user_id", userId)
    .in("invite_status", ["accepted", "invited"])
    .order("role")
    .order("created_at")
    .order("user_id");
  if (error) throw new Error("Could not read who is coming", { cause: error });

  const companionsBySessionId = new Map<
    string,
    { going: SessionCompanions["going"][number][]; invitedCount: number }
  >();
  for (const companion of z.array(sessionCompanionRowSchema).parse(data)) {
    const companions = companionsBySessionId.get(companion.sessionId) ?? {
      going: [],
      invitedCount: 0,
    };
    if (companion.inviteStatus === "invited") companions.invitedCount += 1;
    else companions.going.push(companion.user);
    companionsBySessionId.set(companion.sessionId, companions);
  }
  return sessions.map((session) => ({
    ...session,
    companions: companionsBySessionId.get(session.id) ?? NO_COMPANIONS,
  }));
};

const NO_COMPANIONS: SessionCompanions = { going: [], invitedCount: 0 };
