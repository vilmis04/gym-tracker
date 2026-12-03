"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useTransition } from "react";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

import { useBuddyRequestActions } from "./use-buddy-request-actions";

import type { BuddyInviteCardProps, BuddyRelation } from "../buddies.types";

/**
 * The inviter on a buddy invite page (E05-T05): photo or initials, name,
 * and what fits your relation to them — **Send request**, **Accept** (they
 * had already asked you: `send_buddy_request` accepts it, so you become
 * buddies at once), "Request sent" or "Already gym buddies", the last two
 * with a link to the Buddies page.
 *
 * The request runs in a transition that ends with the page re-rendered by
 * the action's `refresh()`, so the button spins until the new relation is
 * shown; a toast confirms (the same messages as the Add-buddy search). Focus
 * then moves to the new status line instead of being lost with the button.
 */
export function BuddyInviteCard({ inviter }: BuddyInviteCardProps) {
  const translate = useTranslations("buddies");
  const locale = useLocale();
  const [isSending, startSending] = useTransition();
  const statusRef = useRef<HTMLParagraphElement>(null);
  const previousRelationRef = useRef(inviter.relation);
  // The page's re-render carries the new relation, so the row callbacks of
  // the search have nothing to do here.
  const actions = useBuddyRequestActions({
    onRelationChange: keepServerRelation,
    onRelationOutdated: keepServerRelation,
  });

  useEffect(() => {
    if (previousRelationRef.current === inviter.relation) return;
    previousRelationRef.current = inviter.relation;
    statusRef.current?.focus();
  }, [inviter.relation]);

  const name = inviter.displayName;
  const requestAction = REQUEST_ACTIONS[inviter.relation];

  const sendRequest = () => {
    startSending(() => actions.sendRequest(inviter));
  };

  return (
    <Card className="w-full max-w-md items-center gap-4 text-center">
      <Avatar name={name} imageUrl={inviter.avatarUrl} size="xl" isDecorative />
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold break-words">{name}</h2>
        <p
          ref={statusRef}
          tabIndex={-1}
          className="text-muted-foreground outline-none"
        >
          {translate(RELATION_MESSAGE_KEYS[inviter.relation])}
        </p>
      </div>
      {requestAction === null ? (
        <Button variant="secondary" asChild className="w-full">
          <Link href={getAppPath(locale, "buddies")}>
            {translate("goToBuddies")}
          </Link>
        </Button>
      ) : (
        <Button
          size="lg"
          className="w-full"
          isLoading={isSending}
          aria-label={translate(requestAction.accessibleLabelKey, { name })}
          onClick={sendRequest}
        >
          {translate(requestAction.labelKey)}
        </Button>
      )}
    </Card>
  );
}

const keepServerRelation = () => {};

const RELATION_MESSAGE_KEYS = {
  none: "inviteFrom",
  pending_in: "wantsToBeBuddy",
  pending_out: "inviteRequested",
  buddy: "inviteAlreadyBuddies",
} as const satisfies Record<BuddyRelation, string>;

/** The button that sends the request, or `null` when there is nothing to send. */
const REQUEST_ACTIONS = {
  none: { labelKey: "sendRequest", accessibleLabelKey: "sendRequestTo" },
  pending_in: { labelKey: "accept", accessibleLabelKey: "acceptRequestFrom" },
  pending_out: null,
  buddy: null,
} as const satisfies Record<
  BuddyRelation,
  { labelKey: string; accessibleLabelKey: string } | null
>;
