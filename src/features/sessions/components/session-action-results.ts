import { errorMessageKey, ErrorCode } from "@/lib/errors";

/**
 * The message key for a failed invitation answer or leave (E07-T04):
 * `NOT_FOUND` / `CONFLICT` mean the invitation or membership changed
 * meanwhile (answered elsewhere, removed, the session finished), and the
 * action's `refresh()` has already brought the page up to date.
 */
export const getParticipationFailureMessageKey = (
  error: ErrorCode,
  changedMessageKey: "sessions.invitationChanged" | "sessions.sessionChanged",
) =>
  error === ErrorCode.NOT_FOUND || error === ErrorCode.CONFLICT
    ? changedMessageKey
    : errorMessageKey[error];
