import { z } from "zod";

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
  scheduledAt: z.iso.datetime({ offset: true }).nullable(),
  title: z
    .string()
    .trim()
    .max(SESSION_TITLE_MAX_LENGTH)
    .transform(toNullWhenBlank),
  location: z
    .string()
    .trim()
    .max(SESSION_LOCATION_MAX_LENGTH)
    .transform(toNullWhenBlank),
  buddyIds: z.array(userIdSchema).max(INVITEE_COUNT_MAX),
});

/** A session's id, as the session endpoints' paths take it. */
export const sessionIdSchema = z.uuid();

/** What creating a session answers: the new session's id. */
export const createdSessionSchema = z.object({ id: z.uuid() });

function toNullWhenBlank(text: string): string | null {
  return text === "" ? null : text;
}
