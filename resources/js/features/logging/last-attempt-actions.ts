import { sessionIdSchema } from "@/features/sessions/schemas";
import { requestJson } from "@/lib/http/request-json";
import { type Result } from "@/lib/result";

import { sessionLastAttemptsSchema } from "./schemas";

import type { LastAttemptsInput, SessionLastAttempts } from "./logging.types";

/**
 * Reads the last attempts (D6) of a session's accepted participants at its
 * exercises, in one request: all of them, or the one `exerciseId` (a
 * catalog exercise; one not in the session answers `[]`).
 *
 * - Only invited → `FORBIDDEN`; not in the session → `NOT_FOUND`
 */
export function fetchLastAttempts({
  sessionId,
  exerciseId,
  signal,
}: LastAttemptsInput): Promise<Result<SessionLastAttempts[]>> {
  const parsedSessionId = sessionIdSchema.safeParse(sessionId);
  if (!parsedSessionId.success) {
    return Promise.resolve({ ok: false, error: "NOT_FOUND" });
  }
  const query =
    exerciseId === undefined
      ? ""
      : `?${new URLSearchParams({ exercise: exerciseId }).toString()}`;
  return requestJson({
    method: "GET",
    url: `/actions/sessions/${parsedSessionId.data}/last-attempts${query}`,
    schema: sessionLastAttemptsSchema,
    signal,
  });
}
