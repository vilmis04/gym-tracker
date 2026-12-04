"use client";

import { Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useOptimistic, useRef, useTransition } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { showToast } from "@/components/ui/toast";
import { runAction } from "@/lib/actions/run-action";
import { errorMessageKey } from "@/lib/errors";

import { AddBuddyButton } from "./add-buddy-button";
import { getRequestFailureMessageKey } from "./buddy-action-results";
import { BuddyList } from "./buddy-list";
import { IncomingRequestCard } from "./incoming-request-card";
import {
  acceptBuddyRequest,
  declineBuddyRequest,
  removeBuddy,
} from "../actions";

import type {
  BuddiesPageContentProps,
  Buddy,
  BuddyLists,
  BuddyRequest,
  OptimisticBuddiesChange,
  RequestAnswer,
} from "../buddies.types";

/**
 * The Buddies page body (E05-T03): incoming request cards on top (mock-up:
 * "Tomas wants to be your gym buddy" with **Decline** / **Accept**), then
 * the buddy list (E05-T04), or one empty state with **Add buddy** when
 * there is neither. No tabs: the mock-up has the cards above the list.
 *
 * Answers and removals are optimistic: the card / row disappears (and an
 * accepted person joins the list) at once, while the Server Action runs in
 * a transition. The action's `refresh()` re-renders the page with the
 * database's lists in the same response, which then replace the optimistic
 * ones; on a failure they are the old lists again (rollback) and a toast
 * says what happened.
 */
export function BuddiesPageContent({
  incomingRequests,
  outgoingRequests,
  inviteCode,
  buddies,
}: BuddiesPageContentProps) {
  const translate = useTranslations();
  const [, startTransition] = useTransition();
  const contentRef = useRef<HTMLDivElement>(null);
  const lists = useMemo(
    () => ({ incomingRequests, buddies }),
    [incomingRequests, buddies],
  );
  const [optimisticLists, applyChange] = useOptimistic(
    lists,
    applyOptimisticChange,
  );

  const answerRequest = (request: BuddyRequest, answer: RequestAnswer) => {
    // The card (and the focused button) is about to disappear.
    contentRef.current?.focus();
    const name = request.user.displayName;
    startTransition(async () => {
      applyChange({
        type: "answer",
        request,
        answer,
        answeredAt: new Date().toISOString(),
      });
      const result = await runAction(() =>
        ANSWER_ACTIONS[answer]({ userId: request.user.id }),
      );
      if (!result.ok) {
        showToast(translate(getRequestFailureMessageKey(result.error)));
        return;
      }
      showToast(translate(ANSWER_MESSAGE_KEYS[answer], { name }));
    });
  };

  const removeBuddyFromList = (buddy: Buddy) => {
    // The row (and its ⋯ button) is about to disappear.
    contentRef.current?.focus();
    const name = buddy.user.displayName;
    const { connectionId } = buddy;
    startTransition(async () => {
      applyChange({ type: "remove", connectionId });
      const result = await runAction(() => removeBuddy({ connectionId }));
      if (!result.ok) {
        showToast(translate(errorMessageKey[result.error]));
        return;
      }
      showToast(translate("buddies.buddyRemoved", { name }));
    });
  };

  const hasRequests = optimisticLists.incomingRequests.length > 0;
  const hasBuddies = optimisticLists.buddies.length > 0;

  return (
    <div
      ref={contentRef}
      tabIndex={-1}
      className="flex flex-col gap-6 outline-none"
    >
      {hasRequests && (
        <ul
          aria-label={translate("buddies.incomingRequests")}
          className="flex flex-col gap-3"
        >
          {optimisticLists.incomingRequests.map((request) => (
            <IncomingRequestCard
              key={request.connectionId}
              request={request}
              onAnswer={answerRequest}
            />
          ))}
        </ul>
      )}
      {hasBuddies && (
        <BuddyList
          buddies={optimisticLists.buddies}
          onRemove={removeBuddyFromList}
        />
      )}
      {!hasRequests && !hasBuddies && (
        <EmptyState
          icon={<Users aria-hidden="true" size={20} strokeWidth={1.5} />}
          message={translate("buddies.emptyState")}
          action={
            <AddBuddyButton
              outgoingRequests={outgoingRequests}
              inviteCode={inviteCode}
              variant="labelled"
            />
          }
        />
      )}
    </div>
  );
}

const applyOptimisticChange = (
  current: BuddyLists,
  change: OptimisticBuddiesChange,
): BuddyLists => {
  if (change.type === "remove") {
    return {
      ...current,
      buddies: current.buddies.filter(
        ({ connectionId }) => connectionId !== change.connectionId,
      ),
    };
  }
  const { request, answer, answeredAt } = change;
  const incomingRequests = current.incomingRequests.filter(
    ({ connectionId }) => connectionId !== request.connectionId,
  );
  if (answer === "decline") return { ...current, incomingRequests };
  return {
    incomingRequests,
    buddies: [
      {
        connectionId: request.connectionId,
        user: request.user,
        buddiesSince: answeredAt,
        lastTrainedTogetherAt: null,
      },
      ...current.buddies,
    ],
  };
};

const ANSWER_ACTIONS = {
  accept: acceptBuddyRequest,
  decline: declineBuddyRequest,
} as const satisfies Record<RequestAnswer, unknown>;

const ANSWER_MESSAGE_KEYS = {
  accept: "buddies.becameBuddies",
  decline: "buddies.requestDeclined",
} as const satisfies Record<RequestAnswer, string>;
