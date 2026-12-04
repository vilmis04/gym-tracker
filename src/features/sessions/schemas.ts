import { z } from "zod";

import { userIdSchema } from "@/features/buddies/schemas";
import { Constants } from "@/types/database";

import {
  DEFAULT_SESSION_LIST_TAB,
  SESSION_LIST_TABS,
} from "./session-list-tabs";

/** Longest title or location (the `gym_sessions` checks). */
export const SESSION_TEXT_MAX_LENGTH = 100;

/** Most buddies invited at once; far more than a gym group. */
export const MAX_INVITEE_COUNT = 50;

/**
 * How far in the past a planned time may be: the time picker has minutes,
 * not seconds, and the browser's clock may be a little behind the server's.
 */
export const PLANNED_TIME_TOLERANCE_MILLISECONDS = 60 * 1000;

/**
 * A planned session's time is in the future (within
 * `PLANNED_TIME_TOLERANCE_MILLISECONDS`). Checked by the form before it
 * submits and again by `createSession()`; the database accepts any time.
 */
export function isPlannedTimeValid(scheduledAt: Date, now: Date): boolean {
  return (
    scheduledAt.getTime() >= now.getTime() - PLANNED_TIME_TOLERANCE_MILLISECONDS
  );
}

// Trimmed, at most 100 characters; empty means "not given" (`undefined`),
// so the database stores null and the app shows the default title.
const optionalSessionTextSchema = z
  .string()
  .trim()
  .max(SESSION_TEXT_MAX_LENGTH)
  .optional()
  .transform((text) => (text === "" ? undefined : text));

const sessionDetailsShape = {
  title: optionalSessionTextSchema,
  location: optionalSessionTextSchema,
  inviteeIds: z.array(userIdSchema).max(MAX_INVITEE_COUNT).default([]),
};

/**
 * Input of `createSession()` (E07-T02). **Start now** (`active`) starts
 * at the moment the server creates it, so it has no time; **Plan for later**
 * (`planned`) needs one in the future (ISO 8601 with offset).
 */
export const createSessionInputSchema = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("active"), ...sessionDetailsShape }),
  z.strictObject({
    status: z.literal("planned"),
    scheduledAt: z.iso
      .datetime({ offset: true })
      .refine((scheduledAt) =>
        isPlannedTimeValid(new Date(scheduledAt), new Date()),
      ),
    ...sessionDetailsShape,
  }),
]);

/**
 * The New session page's query (`/sessions/new?buddy={userId}`): a buddy
 * to pre-select. Anything else (a repeated or malformed value) is ignored.
 */
export const newSessionSearchParamsSchema = z.object({
  buddy: userIdSchema.optional().catch(undefined),
});

const sessionStatusSchema = z.enum(Constants.public.Enums.gym_session_status);

const sessionInviteStatusSchema = z.enum(
  Constants.public.Enums.session_invite_status,
);

const sessionParticipantRoleSchema = z.enum(
  Constants.public.Enums.session_participant_role,
);

/** A session id from the URL; anything else is simply not found. */
export const sessionIdSchema = z.uuid();

/** The `gym_sessions` columns the app reads. */
const sessionRowShape = {
  id: z.uuid(),
  title: z.string().nullable(),
  status: sessionStatusSchema,
  scheduled_at: z.iso.datetime({ offset: true }),
  started_at: z.iso.datetime({ offset: true }).nullable(),
  location: z.string().nullable(),
};

/** A participant's profile (co-participants' are visible through RLS). */
const participantProfileSchema = z.object({
  id: z.string().min(1),
  display_name: z.string(),
  avatar_url: z.string().nullable(),
});

/** The signed-in user's participation joined to its active session. */
export const activeSessionRowSchema = z
  .object({
    session: z.object(sessionRowShape),
  })
  .transform(({ session }) => ({
    id: session.id,
    title: session.title,
    scheduledAt: session.scheduled_at,
    startedAt: session.started_at,
  }));

/** A participation joined to its session's location (recent locations). */
export const sessionLocationRowSchema = z.object({
  session: z.object({ location: z.string().min(1) }),
});

/**
 * A session with its participant list and their profiles (the session
 * page). Profiles of co-participants are visible through RLS (E07-T01).
 */
export const sessionDetailsRowSchema = z
  .object({
    ...sessionRowShape,
    completed_at: z.iso.datetime({ offset: true }).nullable(),
    // The computed field `is_session_editable(gym_sessions)` (E07-T06).
    is_session_editable: z.boolean(),
    owner_id: z.string().min(1),
    participants: z.array(
      z.object({
        role: sessionParticipantRoleSchema,
        invite_status: sessionInviteStatusSchema,
        profile: participantProfileSchema,
        // Who invited them; null on the owner's row and once that user is gone.
        inviter: z.object({ display_name: z.string() }).nullable(),
      }),
    ),
  })
  .transform((row) => ({
    id: row.id,
    title: row.title,
    status: row.status,
    scheduledAt: row.scheduled_at,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    isEditable: row.is_session_editable,
    location: row.location,
    ownerId: row.owner_id,
    participants: row.participants.map((participant) => ({
      role: participant.role,
      inviteStatus: participant.invite_status,
      inviterName: participant.inviter?.display_name ?? null,
      user: {
        id: participant.profile.id,
        displayName: participant.profile.display_name,
        avatarUrl: participant.profile.avatar_url,
      },
    })),
  }));

/** The signed-in user's own participant row (any answer). */
export const ownInviteStatusRowSchema = z
  .object({ invite_status: sessionInviteStatusSchema })
  .transform((row) => ({ inviteStatus: row.invite_status }));

/**
 * Input of the invitation answers and **Leave session** (E07-T04) and of
 * the status changes (E07-T05: start, complete, reopen, cancel).
 */
export const sessionActionInputSchema = z.strictObject({
  sessionId: sessionIdSchema,
});

// Trimmed, at most 100 characters; empty clears it (`null`: the default
// title is shown, no location).
const editableSessionTextSchema = z
  .string()
  .trim()
  .max(SESSION_TEXT_MAX_LENGTH)
  .transform((text) => (text === "" ? null : text));

/**
 * Input of `updateSessionDetails()` (E07-T05: the owner's **Edit details**).
 * `scheduledAt` only for a planned session (ISO 8601 with offset, in the
 * future, as when planning it); left out, the time stays as it is.
 */
export const updateSessionDetailsInputSchema = z.strictObject({
  sessionId: sessionIdSchema,
  title: editableSessionTextSchema,
  location: editableSessionTextSchema,
  scheduledAt: z.iso
    .datetime({ offset: true })
    .refine((scheduledAt) =>
      isPlannedTimeValid(new Date(scheduledAt), new Date()),
    )
    .optional(),
});

/** Input of `inviteToSession()` (E07-T05: **Invite buddies**). */
export const inviteToSessionInputSchema = z.strictObject({
  sessionId: sessionIdSchema,
  inviteeIds: z.array(userIdSchema).min(1).max(MAX_INVITEE_COUNT),
});

/** Input of `removeSessionParticipant()` (E07-T05). */
export const removeSessionParticipantInputSchema = z.strictObject({
  sessionId: sessionIdSchema,
  userId: userIdSchema,
});

/** Sessions per History page (the scope's "20 per page"). */
export const SESSION_HISTORY_PAGE_SIZE = 20;

/** A Sessions page tab (E07-T03). */
export const sessionListTabSchema = z.enum(SESSION_LIST_TABS);

/**
 * The Sessions page's query (`/sessions?tab=invitations`): the open tab.
 * Anything else (missing, repeated, unknown) opens Upcoming.
 */
export const sessionsSearchParamsSchema = z.object({
  tab: sessionListTabSchema.catch(DEFAULT_SESSION_LIST_TAB),
});

/**
 * Where the next History page starts: the last listed session's
 * `happenedAt` (the database's timestamp text, kept as is: a `Date` would
 * drop the microseconds and repeat or skip sessions) and id.
 */
export const sessionHistoryCursorSchema = z.strictObject({
  happenedAt: z.iso.datetime({ offset: true }),
  sessionId: z.uuid(),
});

/** Input of `loadSessionHistoryPage()` (E07-T03). */
export const loadSessionHistoryPageInputSchema = z.strictObject({
  cursor: sessionHistoryCursorSchema,
});

const sessionListShape = z.object({
  id: sessionRowShape.id,
  title: sessionRowShape.title,
  status: sessionRowShape.status,
  scheduled_at: sessionRowShape.scheduled_at,
  started_at: sessionRowShape.started_at,
});

const toSessionListItem = (session: z.output<typeof sessionListShape>) => ({
  id: session.id,
  title: session.title,
  status: session.status,
  scheduledAt: session.scheduled_at,
  startedAt: session.started_at,
});

/** The signed-in user's participation joined to an upcoming session. */
export const upcomingSessionRowSchema = z
  .object({ session: sessionListShape })
  .transform(({ session }) => toSessionListItem(session));

/**
 * The signed-in user's pending invitation joined to its session and the
 * name of who invited them (`invited_by` is null once that user is gone).
 */
export const sessionInvitationRowSchema = z
  .object({
    created_at: z.iso.datetime({ offset: true }),
    inviter: z.object({ display_name: z.string() }).nullable(),
    session: sessionListShape,
  })
  .transform((row) => ({
    ...toSessionListItem(row.session),
    invitedAt: row.created_at,
    inviterName: row.inviter?.display_name ?? null,
  }));

/** A row of `list_session_history()`. */
export const sessionHistoryRowSchema = sessionListShape
  .extend({ happened_at: z.iso.datetime({ offset: true }) })
  .transform((row) => ({
    ...toSessionListItem(row),
    happenedAt: row.happened_at,
  }));

/** Someone on a listed session's participant list, for "who's coming". */
export const sessionCompanionRowSchema = z
  .object({
    session_id: z.uuid(),
    invite_status: sessionInviteStatusSchema,
    profile: participantProfileSchema,
  })
  .transform((row) => ({
    sessionId: row.session_id,
    inviteStatus: row.invite_status,
    user: {
      id: row.profile.id,
      displayName: row.profile.display_name,
      avatarUrl: row.profile.avatar_url,
    },
  }));
