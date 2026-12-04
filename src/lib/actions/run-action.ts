import { ErrorCode } from "@/lib/errors";
import type { Result } from "@/lib/result";

/**
 * Calls a Server Action from the browser. A call that throws (offline, or an
 * action ID from an older deployment) never ran: it becomes `UNKNOWN`, so
 * callers handle one `Result` (E05-T02; shared since E07-T02).
 */
export const runAction = <T>(
  action: () => Promise<Result<T>>,
): Promise<Result<T>> =>
  action().catch((): Result<T> => ({ ok: false, error: ErrorCode.UNKNOWN }));
