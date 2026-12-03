"use client";

import { Check, Clock, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";

import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";

import { useBuddyRequestActions } from "./use-buddy-request-actions";

import type {
  BuddyRelation,
  RelationStatusProps,
  UserSearchResult,
  UserSearchResultRowProps,
} from "../buddies.types";

/**
 * One person in the Add-buddy search (E05-T02), laid out like the Buddies
 * mock-up's rows (40 px avatar, 16 px name, 68 px tall), with the action for
 * the current relation on the right: **Send request**, **Requested** + a
 * cancel button, **Accept**, or **Buddies**. "Requested" and "Buddies" are
 * status text rather than disabled buttons, so they stay readable and
 * aren't announced as controls that do nothing.
 *
 * After an action the button it was on is replaced by the new relation's,
 * so focus moves to the new control (or the status text), instead of being
 * lost to the page.
 */
export function UserSearchResultRow({
  user,
  onRelationChange,
  onRelationOutdated,
}: UserSearchResultRowProps) {
  const translate = useTranslations("buddies");
  const [isPending, setIsPending] = useState(false);
  const actionAreaRef = useRef<HTMLDivElement>(null);
  const shouldMoveFocusRef = useRef(false);

  const handleRelationChange = useCallback(
    (userId: string, relation: BuddyRelation) => {
      shouldMoveFocusRef.current = true;
      onRelationChange(userId, relation);
    },
    [onRelationChange],
  );
  const actions = useBuddyRequestActions({
    onRelationChange: handleRelationChange,
    onRelationOutdated,
  });

  useEffect(() => {
    if (!shouldMoveFocusRef.current) return;
    shouldMoveFocusRef.current = false;
    const actionArea = actionAreaRef.current;
    const nextFocusTarget =
      actionArea?.querySelector<HTMLElement>("button") ??
      actionArea?.querySelector<HTMLElement>("[tabindex='-1']");
    nextFocusTarget?.focus();
  }, [user.relation]);

  const runAction = async (
    action: (target: UserSearchResult) => Promise<void>,
  ) => {
    setIsPending(true);
    try {
      await action(user);
    } finally {
      setIsPending(false);
    }
  };

  const name = user.displayName;

  const renderAction = () => {
    switch (user.relation) {
      case "none":
        return (
          <Button
            variant="secondary"
            size="sm"
            isLoading={isPending}
            aria-label={translate("sendRequestTo", { name })}
            onClick={() => runAction(actions.sendRequest)}
          >
            {translate("sendRequest")}
          </Button>
        );
      case "pending_out":
        return (
          <>
            <RelationStatus icon={<Clock {...STATUS_ICON_PROPS} />}>
              {translate("requested")}
            </RelationStatus>
            <Button
              variant="ghost"
              size="icon"
              isLoading={isPending}
              aria-label={translate("cancelRequestTo", { name })}
              onClick={() => runAction(actions.cancelRequest)}
            >
              {!isPending && (
                <X aria-hidden="true" size={20} strokeWidth={1.5} />
              )}
            </Button>
          </>
        );
      case "pending_in":
        return (
          <Button
            size="sm"
            isLoading={isPending}
            aria-label={translate("acceptRequestFrom", { name })}
            onClick={() => runAction(actions.acceptRequest)}
          >
            {translate("accept")}
          </Button>
        );
      case "buddy":
        return (
          <RelationStatus icon={<Check {...STATUS_ICON_PROPS} />}>
            {translate("buddies")}
          </RelationStatus>
        );
    }
  };

  return (
    <li className="flex min-h-17 items-center gap-3 border-b border-border py-3 last:border-b-0">
      <Avatar name={name} imageUrl={user.avatarUrl} isDecorative />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate font-medium">{name}</span>
        {user.relation === "pending_in" && (
          <span className="text-sm text-muted-foreground">
            {translate("wantsToBeBuddy")}
          </span>
        )}
      </div>
      <div ref={actionAreaRef} className="flex shrink-0 items-center gap-1">
        {renderAction()}
      </div>
    </li>
  );
}

const RelationStatus = ({ icon, children }: RelationStatusProps) => (
  // Focusable from script only: where focus goes when an action ends here.
  <span
    tabIndex={-1}
    className="flex items-center gap-1.5 px-1 text-sm text-muted-foreground outline-none"
  >
    {icon}
    {children}
  </span>
);

const STATUS_ICON_PROPS = {
  "aria-hidden": true,
  size: 16,
  strokeWidth: 1.5,
} as const;
