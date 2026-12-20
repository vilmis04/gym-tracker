import { router } from "@inertiajs/react";
import { useState } from "react";
import { useTranslations } from "use-intl";

import { showToast } from "@/components/ui/toast";
import { errorMessageKey, ErrorCode } from "@/lib/errors";

import {
  changeSessionStatus,
  removeSessionParticipant,
} from "../session-actions";

import type {
  SessionManagementOptions,
  SessionParticipant,
  SessionStatusAction,
  SessionStatusChange,
} from "../sessions.types";

/**
 * The session page's status changes and the owner's removal of a
 * participant (E07-T05), each confirmed with a toast and followed by a
 * reload, so the page shows the session as the server has it (the others'
 * changes too: live updates come with E08-T07). Focus then moves to the
 * page's content, as the button that was used may be gone.
 *
 * A change that finds the session changed meanwhile (`CONFLICT`: completed
 * or cancelled by someone else, past the edit window; `NOT_FOUND`: the
 * reader or the participant is out) says so and reloads too.
 *
 * After **Complete** the page shows the completed session; E09-T02's
 * session summary will take its place.
 */
export function useSessionManagement({
  sessionId,
  contentRef,
}: SessionManagementOptions) {
  const translate = useTranslations();
  const [pendingAction, setPendingAction] =
    useState<SessionStatusAction | null>(null);

  const reload = (onFinish?: () => void) =>
    router.reload({
      onFinish: () => {
        onFinish?.();
        contentRef.current?.focus();
      },
    });

  const handleFailure = (error: ErrorCode, onFinish?: () => void) => {
    if (OUTDATED_PAGE_ERRORS.has(error)) {
      showToast(translate("sessions.sessionChanged"));
      reload(onFinish);
      return;
    }
    showToast(translate(errorMessageKey[error]));
    onFinish?.();
  };

  const runStatusAction = async (action: SessionStatusAction) => {
    if (pendingAction !== null) return;
    setPendingAction(action);
    const { status, messageKey } = STATUS_ACTIONS[action];
    const result = await changeSessionStatus({ sessionId, status });
    const finish = () => setPendingAction(null);
    if (!result.ok) {
      handleFailure(result.error, finish);
      return;
    }
    showToast(translate(messageKey));
    reload(finish);
  };

  const removeParticipant = async ({ user }: SessionParticipant) => {
    const result = await removeSessionParticipant({
      sessionId,
      userId: user.id,
    });
    if (!result.ok) {
      handleFailure(result.error);
      return;
    }
    showToast(
      translate("sessions.participantRemoved", { name: user.displayName }),
    );
    reload();
  };

  return { pendingAction, runStatusAction, removeParticipant };
}

const STATUS_ACTIONS = {
  start: { status: "active", messageKey: "sessions.sessionStarted" },
  complete: { status: "completed", messageKey: "sessions.sessionCompleted" },
  reopen: { status: "active", messageKey: "sessions.sessionReopened" },
  cancel: { status: "cancelled", messageKey: "sessions.sessionCancelled" },
} as const satisfies Record<
  SessionStatusAction,
  { status: SessionStatusChange; messageKey: `sessions.${string}` }
>;

// The page is out of date: the reload shows why (or the 404 page).
const OUTDATED_PAGE_ERRORS: ReadonlySet<ErrorCode> = new Set([
  ErrorCode.CONFLICT,
  ErrorCode.NOT_FOUND,
  ErrorCode.FORBIDDEN,
]);
