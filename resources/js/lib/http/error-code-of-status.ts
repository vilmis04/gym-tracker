import { ErrorCode } from "@/lib/errors";

/** What a failed response means when its body doesn't say. */
export function getErrorCodeOfStatus(status: number): ErrorCode {
  return STATUS_CODES[status] ?? ErrorCode.UNKNOWN;
}

// 419 is an expired CSRF token (the page was open too long), which signing
// in again fixes.
const STATUS_CODES: Partial<Record<number, ErrorCode>> = {
  401: ErrorCode.UNAUTHORIZED,
  403: ErrorCode.FORBIDDEN,
  404: ErrorCode.NOT_FOUND,
  409: ErrorCode.CONFLICT,
  419: ErrorCode.UNAUTHORIZED,
  422: ErrorCode.VALIDATION,
  423: ErrorCode.LOCKED,
  429: ErrorCode.TOO_MANY_REQUESTS,
};
