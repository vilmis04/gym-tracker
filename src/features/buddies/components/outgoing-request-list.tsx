"use client";

import { useTranslations } from "next-intl";
import { useId, useOptimistic, useRef, useTransition } from "react";

import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";
import { runAction } from "@/lib/actions/run-action";
import { useFormat } from "@/lib/i18n/format/use-format";

import { getRequestFailureMessageKey } from "./buddy-action-results";
import { cancelBuddyRequest } from "../actions";

import type {
  BuddyRequest,
  OutgoingRequestListProps,
  OutgoingRequestRowProps,
} from "../buddies.types";

/**
 * "Sent requests" in the Add-buddy sheet (E05-T03, docs/open-questions.md
 * Q14): the user's pending requests, newest first, each with avatar, name,
 * sent date and **Cancel**. A request the other user declined is simply
 * gone (no reason shown). Cancelling is optimistic like the request cards:
 * the row disappears at once and comes back with a toast if it fails.
 */
export function OutgoingRequestList({ requests }: OutgoingRequestListProps) {
  const translate = useTranslations();
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [, startTransition] = useTransition();
  const [optimisticRequests, removeRequest] = useOptimistic(
    requests,
    (current, connectionId: string) =>
      current.filter((request) => request.connectionId !== connectionId),
  );

  const cancelRequest = (request: BuddyRequest) => {
    // The row (and the focused button) is about to disappear.
    headingRef.current?.focus();
    const name = request.user.displayName;
    startTransition(async () => {
      removeRequest(request.connectionId);
      const result = await runAction(() =>
        cancelBuddyRequest({ userId: request.user.id }),
      );
      if (!result.ok) {
        showToast(translate(getRequestFailureMessageKey(result.error)));
        return;
      }
      showToast(translate("buddies.requestCancelled", { name }));
    });
  };

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-1">
      <h3
        ref={headingRef}
        id={headingId}
        tabIndex={-1}
        className="text-sm font-medium text-muted-foreground outline-none"
      >
        {translate("buddies.sentRequests")}
      </h3>
      {optimisticRequests.length === 0 ? (
        <p className="py-3 text-sm text-muted-foreground">
          {translate("buddies.sentRequestsEmpty")}
        </p>
      ) : (
        <ul className="flex flex-col">
          {optimisticRequests.map((request) => (
            <OutgoingRequestRow
              key={request.connectionId}
              request={request}
              onCancel={cancelRequest}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

const OutgoingRequestRow = ({ request, onCancel }: OutgoingRequestRowProps) => {
  const translate = useTranslations("buddies");
  const format = useFormat();
  const { user } = request;
  const name = user.displayName;

  return (
    <li className="flex min-h-17 items-center gap-3 border-b border-border py-3 last:border-b-0">
      <Avatar name={name} imageUrl={user.avatarUrl} isDecorative />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate font-medium">{name}</span>
        <span className="text-sm text-muted-foreground">
          {translate("sentOn", { date: format.date(new Date(request.sentAt)) })}
        </span>
      </div>
      <Button
        variant="secondary"
        size="sm"
        aria-label={translate("cancelRequestTo", { name })}
        onClick={() => onCancel(request)}
      >
        {translate("cancel")}
      </Button>
    </li>
  );
};
