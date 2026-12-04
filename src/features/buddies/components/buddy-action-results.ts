import { errorMessageKey, ErrorCode } from "@/lib/errors";

/**
 * The message key for a failed accept / decline / cancel: `NOT_FOUND` means
 * the request was cancelled or answered meanwhile, and the action's
 * `refresh()` has already brought the lists up to date.
 */
export const getRequestFailureMessageKey = (error: ErrorCode) =>
  error === ErrorCode.NOT_FOUND
    ? "buddies.requestOutdated"
    : errorMessageKey[error];
