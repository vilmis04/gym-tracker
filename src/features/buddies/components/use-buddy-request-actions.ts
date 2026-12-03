"use client";

import { useTranslations } from "next-intl";
import { useMemo } from "react";

import { showToast } from "@/components/ui/toast";
import { errorMessageKey, ErrorCode } from "@/lib/errors";
import { useFormat } from "@/lib/i18n/format/use-format";
import type { Result } from "@/lib/result";

import {
  acceptBuddyRequest,
  cancelBuddyRequest,
  sendBuddyRequest,
} from "../actions";

import type {
  BuddyRelation,
  BuddyRequestActionsOptions,
  SendBuddyRequestOutcome,
  UserSearchResult,
} from "../buddies.types";

/**
 * The Add-buddy row actions (E05-T02): call the Server Action, then show the
 * new relation at once (`onRelationChange`) and confirm it with a toast.
 * Failures get a translated toast; when the shown relation turned out to be
 * stale (the request was cancelled, answered or the user deleted meanwhile)
 * `onRelationOutdated` lets the caller load the current one.
 */
export function useBuddyRequestActions({
  onRelationChange,
  onRelationOutdated,
}: BuddyRequestActionsOptions) {
  const translate = useTranslations();
  const format = useFormat();

  return useMemo(() => {
    const showFailure = (error: ErrorCode, outdatedMessage?: string) => {
      if (error === ErrorCode.NOT_FOUND) {
        showToast(outdatedMessage ?? translate(errorMessageKey[error]));
        onRelationOutdated();
        return;
      }
      showToast(translate(errorMessageKey[error]));
    };

    const showSendOutcome = (
      { name, userId }: { name: string; userId: string },
      outcome: SendBuddyRequestOutcome,
    ) => {
      onRelationChange(userId, SEND_OUTCOME_RELATIONS[outcome.status]);
      if (outcome.status === "cooldown") {
        showToast(translate("buddies.requestCooldown", { name }), {
          description: translate("buddies.requestCooldownUntil", {
            date: format.date(new Date(outcome.allowedAt)),
          }),
        });
        return;
      }
      showToast(translate(SEND_OUTCOME_MESSAGE_KEYS[outcome.status], { name }));
    };

    return {
      sendRequest: async ({ id, displayName }: UserSearchResult) => {
        const result = await runAction(() => sendBuddyRequest({ userId: id }));
        if (!result.ok) return showFailure(result.error);
        showSendOutcome({ name: displayName, userId: id }, result.data);
      },
      acceptRequest: async ({ id, displayName }: UserSearchResult) => {
        const result = await runAction(() =>
          acceptBuddyRequest({ userId: id }),
        );
        if (!result.ok)
          return showFailure(
            result.error,
            translate("buddies.requestOutdated"),
          );
        onRelationChange(id, "buddy");
        showToast(translate("buddies.becameBuddies", { name: displayName }));
      },
      cancelRequest: async ({ id, displayName }: UserSearchResult) => {
        const result = await runAction(() =>
          cancelBuddyRequest({ userId: id }),
        );
        if (!result.ok)
          return showFailure(
            result.error,
            translate("buddies.requestOutdated"),
          );
        onRelationChange(id, "none");
        showToast(translate("buddies.requestCancelled", { name: displayName }));
      },
    };
  }, [format, onRelationChange, onRelationOutdated, translate]);
}

const SEND_OUTCOME_RELATIONS: Record<
  SendBuddyRequestOutcome["status"],
  BuddyRelation
> = {
  requested: "pending_out",
  became_buddies: "buddy",
  already_requested: "pending_out",
  already_buddies: "buddy",
  cooldown: "none",
};

const SEND_OUTCOME_MESSAGE_KEYS = {
  requested: "buddies.requestSent",
  became_buddies: "buddies.becameBuddies",
  already_requested: "buddies.alreadyRequested",
  already_buddies: "buddies.alreadyBuddies",
} as const;

// Offline, or an action ID from an older deployment: the action never ran.
const runAction = <T>(action: () => Promise<Result<T>>): Promise<Result<T>> =>
  action().catch((): Result<T> => ({ ok: false, error: ErrorCode.UNKNOWN }));
