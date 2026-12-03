import { z } from "zod";

import { Constants } from "@/types/database";

// Clerk user ids are about 32 characters ("user_2abc…"); anything far longer
// isn't one. Declared first: the schemas below read it while the module loads.
const MAX_USER_ID_LENGTH = 255;

/** The `buddy_relation` enum (`none | pending_out | pending_in | buddy`). */
const buddyRelationSchema = z.enum(
  Constants.public.Enums.buddy_relation,
);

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

/**
 * Input of the buddy request actions: the other user's id (a Clerk user id
 * such as `user_2abc…`; the database decides whether it exists).
 */
export const buddyActionInputSchema = z.strictObject({
  userId: z.string().trim().min(1).max(MAX_USER_ID_LENGTH),
});

/** `buddy_request_cooldown`'s DETAIL: when a new request is allowed again. */
export const cooldownEndSchema = z.iso.datetime();
