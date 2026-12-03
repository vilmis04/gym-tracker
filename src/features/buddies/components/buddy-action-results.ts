import { errorMessageKey, ErrorCode } from "@/lib/errors";
import type { Result } from "@/lib/result";

/**
 * Calls a buddy Server Action from the browser. A call that throws (offline,
 * or an action ID from an older deployment) never ran: it becomes `UNKNOWN`.
 */
export const runBuddyAction = <T>(
  action: () => Promise<Result<T>>,
): Promise<Result<T>> =>
  action().catch((): Result<T> => ({ ok: false, error: ErrorCode.UNKNOWN }));

/**
 * The message key for a failed accept / decline / cancel: `NOT_FOUND` means
 * the request was cancelled or answered meanwhile, and the action's
 * `refresh()` has already brought the lists up to date.
 */
export const getRequestFailureMessageKey = (error: ErrorCode) =>
  error === ErrorCode.NOT_FOUND
    ? "buddies.requestOutdated"
    : errorMessageKey[error];
