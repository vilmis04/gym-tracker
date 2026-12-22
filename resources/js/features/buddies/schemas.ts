import * as z from "zod/mini";

// An invite code: 16 base64url characters, e.g. "BH_3QjV5ihkxm2r5" or
// "Xk-9aQ_0pLmN2bZr"; not "BH_3QjV5ihk" (too short) or "BH+3QjV5ihkxm2r5".
const INVITE_CODE_REGEX = /^[A-Za-z0-9_-]{16}$/;

// A user id is the users table's bigint, as a string ("42").
const USER_ID_REGEX = /^[1-9][0-9]{0,18}$/;

/** A buddy connection's status (`pending | accepted | declined`). */
const buddyConnectionStatusSchema = z.enum(["pending", "accepted", "declined"]);

/** `none | pending_out | pending_in | buddy` (models.BuddyRelation in Go). */
export const buddyRelationSchema = z.enum([
  "none",
  "pending_out",
  "pending_in",
  "buddy",
]);

/** Another user's id, as the server sends it. */
export const userIdSchema = z.string().check(z.regex(USER_ID_REGEX));

/** A row of the Add-buddy search (actions.UserResult in Go); never an email. */
export const userSearchResultSchema = z.object({
  id: userIdSchema,
  displayName: z.string(),
  avatarUrl: z.nullable(z.string()),
  relation: buddyRelationSchema,
});

/** What sending a buddy request did (actions.SendOutcome in Go). */
export const sendBuddyRequestOutcomeSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.enum([
      "requested",
      "became_buddies",
      "already_requested",
      "already_buddies",
    ]),
  }),
  z.object({
    status: z.literal("cooldown"),
    allowedAt: z.iso.datetime({ offset: true }),
  }),
]);

/** Input of `removeBuddy()`: the accepted connection's id. */
export const removeBuddyInputSchema = z.strictObject({
  connectionId: z.uuid(),
});

/**
 * The code of a buddy invite link, `/{locale}/buddies/add/{code}`.
 */
export const inviteCodeSchema = z.string().check(z.regex(INVITE_CODE_REGEX));

/**
 * A `BuddyConnectionChanged` broadcast (events/buddies.go), as the browser
 * receives it on the user's private channel. Parsed rather than trusted.
 */
export const buddyConnectionChangeSchema = z.object({
  connectionId: z.uuid(),
  requesterId: userIdSchema,
  addresseeId: userIdSchema,
  requesterName: z.string(),
  addresseeName: z.string(),
  status: buddyConnectionStatusSchema,
  deleted: z.boolean(),
  createdAt: z.iso.datetime({ offset: true }),
  respondedAt: z.nullable(z.iso.datetime({ offset: true })),
});
