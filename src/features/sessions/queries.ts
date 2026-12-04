import "server-only";

import { z } from "zod";

import { getSignedInUserId } from "@/lib/auth/get-signed-in-user-id";
import { createServerClient } from "@/lib/supabase/server";

import {
  activeSessionRowSchema,
  sessionDetailsRowSchema,
  sessionIdSchema,
  sessionLocationRowSchema,
} from "./schemas";

import type { ActiveSession, SessionDetails } from "./sessions.types";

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
 * builds on it). `null` when the id is malformed, the session doesn't exist,
 * the user can't see it (RLS: only accepted and invited participants) or is
 * signed out. Declined, left and removed participants are left out of the
 * list; the owner comes first.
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
      `id, title, status, scheduled_at, started_at, location, owner_id,
      participants:session_participants(role, invite_status, created_at,
        profile:profiles!session_participants_user_id_fkey(id, display_name, avatar_url))`,
    )
    .eq("id", parsedSessionId.data)
    .in("participants.invite_status", ["accepted", "invited"])
    .order("role", { referencedTable: "participants" })
    .order("created_at", { referencedTable: "participants" })
    .maybeSingle();
  if (error) throw new Error("Could not read the session", { cause: error });
  if (!data) return null;

  return sessionDetailsRowSchema.parse(data);
}

const RECENT_LOCATION_COUNT = 5;

// Enough rows to find a handful of different places among repeated ones.
const RECENT_LOCATION_SCAN_LIMIT = 50;
