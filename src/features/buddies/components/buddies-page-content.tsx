"use client";

import { Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useOptimistic, useRef, useTransition } from "react";

import { EmptyState } from "@/components/ui/empty-state";
import { showToast } from "@/components/ui/toast";

import {
  getRequestFailureMessageKey,
  runBuddyAction,
} from "./buddy-action-results";
import { BuddyList } from "./buddy-list";
import { IncomingRequestCard } from "./incoming-request-card";
import { acceptBuddyRequest, declineBuddyRequest } from "../actions";

import type {
  BuddiesPageContentProps,
  BuddyRequest,
  OptimisticRequestAnswer,
  RequestAnswer,
} from "../buddies.types";

/**
 * The Buddies page body (E05-T03): incoming request cards on top (mock-up:
 * "Tomas wants to be your gym buddy" with **Decline** / **Accept**), then
 * the buddy list, or one empty state when there is neither.
 *
 * Answers are optimistic: the card disappears (and an accepted person joins
 * the list) at once, while the Server Action runs in a transition. The
 * action's `refresh()` re-renders the page with the database's lists in the
 * same response, which then replace the optimistic ones; on a failure they
 * are the old lists again (rollback) and a toast says what happened.
 */
export function BuddiesPageContent({
  incomingRequests,
  buddies,
}: BuddiesPageContentProps) {
  const translate = useTranslations();
  const [, startTransition] = useTransition();
  const contentRef = useRef<HTMLDivElement>(null);
  const lists = useMemo(
    () => ({ incomingRequests, buddies }),
    [incomingRequests, buddies],
  );
  const [optimisticLists, applyAnswer] = useOptimistic(
    lists,
    (current, { request, answer, answeredAt }: OptimisticRequestAnswer) => ({
      incomingRequests: current.incomingRequests.filter(
        ({ connectionId }) => connectionId !== request.connectionId,
      ),
      buddies:
        answer === "accept"
          ? [
              {
                connectionId: request.connectionId,
                user: request.user,
                buddiesSince: answeredAt,
              },
              ...current.buddies,
            ]
          : current.buddies,
    }),
  );

  const answerRequest = (request: BuddyRequest, answer: RequestAnswer) => {
    // The card (and the focused button) is about to disappear.
    contentRef.current?.focus();
    const name = request.user.displayName;
    startTransition(async () => {
      applyAnswer({ request, answer, answeredAt: new Date().toISOString() });
      const result = await runBuddyAction(() =>
        ANSWER_ACTIONS[answer]({ userId: request.user.id }),
      );
      if (!result.ok) {
        showToast(translate(getRequestFailureMessageKey(result.error)));
        return;
      }
      showToast(translate(ANSWER_MESSAGE_KEYS[answer], { name }));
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
      {hasBuddies && <BuddyList buddies={optimisticLists.buddies} />}
      {!hasRequests && !hasBuddies && (
        <EmptyState
          icon={<Users aria-hidden="true" size={20} strokeWidth={1.5} />}
          message={translate("buddies.emptyState")}
        />
      )}
    </div>
  );
}

const ANSWER_ACTIONS = {
  accept: acceptBuddyRequest,
  decline: declineBuddyRequest,
} as const satisfies Record<RequestAnswer, unknown>;

const ANSWER_MESSAGE_KEYS = {
  accept: "buddies.becameBuddies",
  decline: "buddies.requestDeclined",
} as const satisfies Record<RequestAnswer, string>;
