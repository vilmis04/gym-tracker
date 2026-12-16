import { router } from "@inertiajs/react";

import { errorMessageKey, ErrorCode } from "@/lib/errors";
import type { Result } from "@/lib/result";

/**
 * Calls a buddy endpoint, then reloads the page's props whatever the
 * outcome (also when a request was answered meanwhile), so its lists, whose
 * optimistic changes last until then, end up showing the database's state.
 * Resolves once the reload has finished.
 */
export const runBuddyAction = async <T>(
  action: () => Promise<Result<T>>,
): Promise<Result<T>> => {
  const result = await action();
  await new Promise<void>((resolve) => {
    router.reload({ onFinish: () => resolve() });
  });
  return result;
};

/**
 * The message key for a failed accept / decline / cancel: `NOT_FOUND` means
 * the request was cancelled or answered meanwhile, and the reload has
 * already brought the lists up to date.
 */
export const getRequestFailureMessageKey = (error: ErrorCode) =>
  error === ErrorCode.NOT_FOUND
    ? "buddies.requestOutdated"
    : errorMessageKey[error];
