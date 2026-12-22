import * as z from "zod/mini";

import { userIdSchema } from "@/features/buddies/schemas";

// The new session form's limits, as handlers/sessions in Go: keep both in
// step. Lengths count characters after trimming.
export const SESSION_TITLE_MAX_LENGTH = 80;
export const SESSION_LOCATION_MAX_LENGTH = 80;
const INVITEE_COUNT_MAX = 100;

/** A session's status (models.SessionStatus in Go). */
export const sessionStatusSchema = z.enum([
  "planned",
  "active",
  "completed",
  "cancelled",
]);

/**
 * The body of `POST /actions/sessions`: a blank title or location is sent
 * as `null` (none: the page shows the generated title), a `null`
 * `scheduledAt` means now.
 */
export const sessionFormSchema = z.strictObject({
  status: z.enum(["planned", "active"]),
  scheduledAt: z.nullable(z.iso.datetime({ offset: true })),
  title: z.pipe(
    z.string().check(z.trim(), z.maxLength(SESSION_TITLE_MAX_LENGTH)),
    z.transform(toNullWhenBlank),
  ),
  location: z.pipe(
    z.string().check(z.trim(), z.maxLength(SESSION_LOCATION_MAX_LENGTH)),
    z.transform(toNullWhenBlank),
  ),
  buddyIds: z.array(userIdSchema).check(z.maxLength(INVITEE_COUNT_MAX)),
});

/**
 * The body of `PATCH /actions/sessions/{id}` (the owner's **Edit details**):
 * the whole title and location (blank: none), and `scheduledAt` only to
 * move a planned session (left out: unchanged).
 */
export const sessionDetailsSchema = z.strictObject({
  title: sessionFormSchema.shape.title,
  location: sessionFormSchema.shape.location,
  scheduledAt: z.optional(z.iso.datetime({ offset: true })),
});

/** What `POST /actions/sessions/{id}/status` moves a session to. */
export const sessionStatusChangeSchema = z.strictObject({
  status: z.enum(["active", "completed", "cancelled"]),
});

/** The body of `POST /actions/sessions/{id}/participants` (**Invite buddies**). */
export const sessionInviteSchema = z.strictObject({
  buddyIds: z
    .array(userIdSchema)
    .check(z.minLength(1), z.maxLength(INVITEE_COUNT_MAX)),
});

/** A session's id, as the session endpoints' paths take it. */
export const sessionIdSchema = z.uuid();

/** What creating a session answers: the new session's id. */
export const createdSessionSchema = z.object({ id: z.uuid() });

function toNullWhenBlank(text: string): string | null {
  return text === "" ? null : text;
}

/**
 * A change of a session on its presence channel (events.SessionChanged in
 * Go, E08-T07). Only what decides the reload is read.
 */
export const sessionChangedSchema = z.object({
  sessionId: z.string(),
  change: z.enum(["exercises", "sets", "notes", "participants", "session"]),
});

/** Someone on a session's presence channel (handlers/sessions.ChannelMember). */
export const sessionViewerSchema = z.object({ id: userIdSchema });
