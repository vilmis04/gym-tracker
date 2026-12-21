import { requestJson } from "@/lib/http/request-json";
import { type Result } from "@/lib/result";

import { createdSessionSchema, sessionFormSchema } from "./schemas";

import type { CreatedSession, SessionFormValues } from "./sessions.types";

/**
 * Creates a session with the signed-in user as its owner and invites the
 * chosen buddies (all or nothing), returning the new session's id.
 *
 * - Fields breaking sessionFormSchema → `VALIDATION` (checked before
 *   sending), as is **Plan for later** with a time that isn't in the future
 * - Someone who isn't the user's buddy (any more) → `FORBIDDEN`
 */
export async function createSession(
  values: SessionFormValues,
): Promise<Result<CreatedSession>> {
  const parsedValues = sessionFormSchema.safeParse(values);
  if (!parsedValues.success) return { ok: false, error: "VALIDATION" };
  return requestJson({
    method: "POST",
    url: "/actions/sessions",
    body: parsedValues.data,
    schema: createdSessionSchema,
  });
}
