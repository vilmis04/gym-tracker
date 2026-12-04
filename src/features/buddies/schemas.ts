import { z } from "zod";

import { Constants } from "@/types/database";

// An invite code (E04-T03): 16 base64url characters, e.g. "BH_3QjV5ihkxm2r5"
// or "Xk-9aQ_0pLmN2bZr"; not "BH_3QjV5ihk" (too short) or "BH+3QjV5ihkxm2r5".
const INVITE_CODE_REGEX = /^[A-Za-z0-9_-]{16}$/;

// Clerk user ids are about 32 characters ("user_2abc…"); anything far longer
// isn't one. Declared first: the schemas below read it while the module loads.
const MAX_USER_ID_LENGTH = 255;

/** The `buddy_connection_status` enum (`pending | accepted | declined`). */
const buddyConnectionStatusSchema = z.enum(
  Constants.public.Enums.buddy_connection_status,
);

/** The `buddy_relation` enum (`none | pending_out | pending_in | buddy`). */
const buddyRelationSchema = z.enum(Constants.public.Enums.buddy_relation);

/**
 * A `search_users` row as Supabase returns it. The generated types say
 * `avatar_url: string`, but it is `null` for users without a photo, so rows
 * are parsed instead of trusted; the result uses the app's camelCase names.
 */
export const userSearchRowSchema = z
  .object({
    id: z.string().min(1),
    display_name: z.string(),
    avatar_url: z.string().nullable(),
    relation: buddyRelationSchema,
  })
  .transform(({ id, display_name, avatar_url, relation }) => ({
    id,
    displayName: display_name,
    avatarUrl: avatar_url,
    relation,
  }));

const buddyUserRowSchema = z
  .object({
    id: z.string().min(1),
    display_name: z.string(),
    avatar_url: z.string().nullable(),
  })
  .transform(({ id, display_name, avatar_url }) => ({
    id,
    displayName: display_name,
    avatarUrl: avatar_url,
  }));

const buddyConnectionBaseSchema = z.object({
  id: z.uuid(),
  requester_id: z.string().min(1),
  addressee_id: z.string().min(1),
  created_at: z.iso.datetime({ offset: true }),
  requester: buddyUserRowSchema,
  addressee: buddyUserRowSchema,
});

/**
 * A `buddy_connections` row with both users' profiles embedded, as the
 * Buddies page reads it (E05-T03). Only `pending` and `accepted` rows are
 * read; the other side's profile is visible to the caller for exactly those
 * (E05-T01), so a missing profile is an error, not an empty value. An
 * accepted row always has `responded_at` (table check).
 */
export const buddyConnectionRowSchema = z.discriminatedUnion("status", [
  buddyConnectionBaseSchema.extend({
    status: z.literal("pending"),
    responded_at: z.null(),
  }),
  buddyConnectionBaseSchema.extend({
    status: z.literal("accepted"),
    responded_at: z.iso.datetime({ offset: true }),
  }),
]);

/**
 * Another user's id from the client or the URL: a Clerk user id such as
 * `user_2abc…` (the database decides whether it exists). Also the buddies
 * invited from the New session form (E07-T02).
 */
export const userIdSchema = z.string().trim().min(1).max(MAX_USER_ID_LENGTH);

/** Input of the buddy request actions: the other user's id. */
export const buddyActionInputSchema = z.strictObject({ userId: userIdSchema });

/** Input of `removeBuddy()`: the accepted connection's id (E05-T04). */
export const removeBuddyInputSchema = z.strictObject({
  connectionId: z.uuid(),
});

/**
 * The code of a buddy invite link (E05-T05), `/{locale}/buddies/add/{code}`.
 * Checked before the database is asked, so anything else typed into the URL
 * is simply an invalid link.
 */
export const inviteCodeSchema = z.string().regex(INVITE_CODE_REGEX);

/** `buddy_request_cooldown`'s DETAIL: when a new request is allowed again. */
export const cooldownEndSchema = z.iso.datetime();

/**
 * A Supabase Realtime change of `buddy_connections` (E05-T06), as the
 * browser receives it. Untrusted until parsed: a change the user may not see
 * arrives with `errors` and an empty `new`, which fails here. `DELETE`
 * carries only the old row's `id` (RLS), so it is not read further.
 */
export const buddyConnectionChangeSchema = z.discriminatedUnion("eventType", [
  z.object({
    eventType: z.enum(["INSERT", "UPDATE"]),
    new: z.object({
      id: z.uuid(),
      requester_id: z.string().min(1),
      addressee_id: z.string().min(1),
      status: buddyConnectionStatusSchema,
      created_at: z.iso.datetime({ offset: true }),
      responded_at: z.iso.datetime({ offset: true }).nullable(),
    }),
  }),
  z.object({ eventType: z.literal("DELETE") }),
]);

/**
 * A `list_last_trained_together` row (E07-T02): when the signed-in user last
 * shared a completed session with `user_id`.
 */
export const lastTrainedTogetherRowSchema = z.object({
  user_id: z.string().min(1),
  last_trained_together_at: z.iso.datetime({ offset: true }),
});

/** A `profiles` row's name, as `readUserDisplayName()` reads it (E05-T06). */
export const displayNameRowSchema = z.object({ display_name: z.string() });
