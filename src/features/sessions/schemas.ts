import { z } from "zod";

import { userIdSchema } from "@/features/buddies/schemas";
import { Constants } from "@/types/database";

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
    owner_id: z.string().min(1),
    participants: z.array(
      z.object({
        role: sessionParticipantRoleSchema,
        invite_status: sessionInviteStatusSchema,
        profile: z.object({
          id: z.string().min(1),
          display_name: z.string(),
          avatar_url: z.string().nullable(),
        }),
      }),
    ),
  })
  .transform((row) => ({
    id: row.id,
    title: row.title,
    status: row.status,
    scheduledAt: row.scheduled_at,
    startedAt: row.started_at,
    location: row.location,
    ownerId: row.owner_id,
    participants: row.participants.map((participant) => ({
      role: participant.role,
      inviteStatus: participant.invite_status,
      user: {
        id: participant.profile.id,
        displayName: participant.profile.display_name,
        avatarUrl: participant.profile.avatar_url,
      },
    })),
  }));
