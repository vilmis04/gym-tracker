import { router } from "@inertiajs/react";
import { useState } from "react";
import { useLocale, useTranslations } from "use-intl";

import { showToast } from "@/components/ui/toast";
import { errorMessageKey, type ErrorCode } from "@/lib/errors";

import {
  changeSessionStatus,
  removeSessionParticipant,
} from "../session-actions";
import { getSessionSummaryPath } from "../session-paths";
import { getOutdatedSessionMessageKey } from "./session-action-results";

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
 * or cancelled by someone else; `NOT_FOUND`: the reader or the participant
 * is out) or locked (`LOCKED`: past its edit window, E07-T06) says so and
 * reloads too.
 *
 * After **Complete** the reader's summary (E09-T02) takes the page's place,
 * in the browser's history too: Back would show it as still active. With
 * sets or notes that aren't saved yet the page stays, as leaving loses them.
 */
export function useSessionManagement({
  sessionId,
  contentRef,
  hasUnsavedChangesRef,
}: SessionManagementOptions) {
  const translate = useTranslations();
  const locale = useLocale();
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
    const outdatedMessageKey = getOutdatedSessionMessageKey(error);
    if (outdatedMessageKey !== null) {
      showToast(translate(outdatedMessageKey));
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
    if (action === "complete" && !hasUnsavedChangesRef.current) {
      router.visit(getSessionSummaryPath(locale, sessionId), {
        replace: true,
        onFinish: finish,
      });
      return;
    }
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
