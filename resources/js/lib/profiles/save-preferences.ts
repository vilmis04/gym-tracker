import * as z from "zod/mini";

import { requestJson } from "@/lib/http/request-json";
import type { Result } from "@/lib/result";

import { preferencesInputSchema } from "./preferences-input-schema";

import type { PreferencesInput } from "./preferences.types";

/**
 * Saves the signed-in user's language and/or theme to their account
 * (E04-T04), so they follow the user to other devices. Called after the
 * change has already been applied on this device (the URL's locale,
 * next-themes' local storage). Returns nothing: the caller only needs to
 * know whether it worked.
 *
 * - Signed out → `UNAUTHORIZED`
 * - Unsupported value or empty input → `VALIDATION`
 */
export async function savePreferences(
  input: PreferencesInput,
): Promise<Result<undefined>> {
  const parsedInput = preferencesInputSchema.safeParse(input);
  if (!parsedInput.success) return { ok: false, error: "VALIDATION" };
  return requestJson({
    method: "PATCH",
    url: "/actions/preferences",
    body: parsedInput.data,
    schema: z.undefined(),
  });
}
