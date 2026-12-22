import { ErrorCode, errorMessageKey } from "@/lib/errors";

import type { AccountFailureKey } from "./settings.types";

/**
 * The message for an export or a deletion that failed: signing in again or
 * waiting helps with some codes, for the others `failureKey` says what failed.
 */
export function getAccountErrorKey(
  error: ErrorCode,
  failureKey: AccountFailureKey,
) {
  return error === ErrorCode.UNAUTHORIZED ||
    error === ErrorCode.TOO_MANY_REQUESTS
    ? errorMessageKey[error]
    : failureKey;
}
