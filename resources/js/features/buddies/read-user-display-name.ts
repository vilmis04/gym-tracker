import type { TypedSupabaseClient } from "@/lib/supabase/types";

import { displayNameRowSchema } from "./schemas";

/**
 * The display name of `userId` as the signed-in user may see it (E05-T06):
 * RLS shows another user's profile only with a pending or accepted
 * connection between them, which is exactly when a buddy notification
 * names them. `null` when the profile isn't visible or the read fails, so
 * the notification falls back to a text without the name.
 */
export async function readUserDisplayName(
  client: TypedSupabaseClient,
  userId: string,
): Promise<string | null> {
  const { data, error } = await client
    .from("profiles")
    .select("display_name")
    .eq("id", userId)
    .maybeSingle();
  if (error) return null;
  const row = displayNameRowSchema.safeParse(data);
  return row.success ? row.data.display_name : null;
}
