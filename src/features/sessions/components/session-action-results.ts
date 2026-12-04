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

/**
 * The message key for a failed session action (E07-T05: start, complete,
 * reopen, cancel, leave, edit details, remove): `NOT_FOUND` / `CONFLICT`
 * mean someone changed the session first (the action's `refresh()` has
 * already brought the page up to date), `LOCKED` that a reopen came after
 * the edit window.
 */
export const getSessionActionFailureMessageKey = (error: ErrorCode) => {
  if (error === ErrorCode.LOCKED) return "sessions.sessionLocked";
  return getParticipationFailureMessageKey(error, "sessions.sessionChanged");
};
