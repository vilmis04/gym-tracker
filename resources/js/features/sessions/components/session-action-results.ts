import { router } from "@inertiajs/react";

import { errorMessageKey, ErrorCode } from "@/lib/errors";
import type { Result } from "@/lib/result";

import type { InvitationAnswer } from "../sessions.types";

/**
 * Calls a session endpoint, then reloads the Sessions page's two lists an
 * answer changes (whatever the outcome, also when the invitation was
 * answered or withdrawn meanwhile), so the optimistic list gives way to the
 * database's. Resolves once the reload has finished.
 */
export const runInvitationAnswer = async <T>(
  action: () => Promise<Result<T>>,
): Promise<Result<T>> => {
  const result = await action();
  await new Promise<void>((resolve) => {
    router.reload({
      only: ["upcoming", "invitations"],
      onFinish: () => resolve(),
    });
  });
  return result;
};

/**
 * The message key for a failed answer: `NOT_FOUND` is an invitation
 * answered or withdrawn meanwhile, `CONFLICT` on Accept a session that
 * ended or was cancelled.
 */
export const getInvitationFailureMessageKey = (
  error: ErrorCode,
  answer: InvitationAnswer,
) => {
  if (error === ErrorCode.NOT_FOUND) return "sessions.invitationOutdated";
  if (error === ErrorCode.CONFLICT && answer === "accept") {
    return "sessions.invitationClosed";
  }
  return errorMessageKey[error];
};
