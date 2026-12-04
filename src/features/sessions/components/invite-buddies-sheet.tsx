"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { showToast } from "@/components/ui/toast";
import { runAction } from "@/lib/actions/run-action";
import { ErrorCode, errorMessageKey } from "@/lib/errors";

import { inviteToSession } from "../actions";
import { BuddyPicker } from "./buddy-picker";

import type {
  InviteBuddiesFormProps,
  InviteBuddiesSheetProps,
} from "../sessions.types";

/**
 * The owner's **Invite buddies** (E07-T05): the New session form's buddy
 * chips (filter over 8) for the buddies who aren't going or invited yet —
 * people who declined, left or were removed can be invited again — and
 * **Invite n**. Sent: "2 invitations sent" and the sheet closes; someone
 * who is no longer a buddy: nobody is invited, the page refreshes with the
 * current buddies and a toast says so.
 */
export function InviteBuddiesSheet({
  sessionId,
  participants,
  buddies,
  isOpen,
  onOpenChange,
  onCloseAutoFocus,
}: InviteBuddiesSheetProps) {
  const translate = useTranslations("sessions");

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent
        aria-describedby={undefined}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <SheetHeader className="min-h-11 justify-center">
          <SheetTitle>{translate("inviteBuddies")}</SheetTitle>
        </SheetHeader>
        <InviteBuddiesForm
          sessionId={sessionId}
          participants={participants}
          buddies={buddies}
          onInvited={() => onOpenChange(false)}
        />
      </SheetContent>
    </Sheet>
  );
}

const InviteBuddiesForm = ({
  sessionId,
  participants,
  buddies,
  onInvited,
}: InviteBuddiesFormProps) => {
  const translate = useTranslations();
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [isInviting, startInviting] = useTransition();

  const invitableBuddies = useMemo(() => {
    const onSessionIds = new Set(
      participants
        .filter(
          ({ inviteStatus }) =>
            inviteStatus === "accepted" || inviteStatus === "invited",
        )
        .map(({ user }) => user.id),
    );
    return buddies.filter(({ user }) => !onSessionIds.has(user.id));
  }, [participants, buddies]);

  // Chosen buddies that left the list meanwhile (the page refreshed) don't count.
  const inviteeIds = invitableBuddies
    .map(({ user }) => user.id)
    .filter((id) => selectedIds.has(id));

  const toggleBuddy = (buddyId: string) => {
    setSelectedIds((currentIds) => {
      const nextIds = new Set(currentIds);
      if (!nextIds.delete(buddyId)) nextIds.add(buddyId);
      return nextIds;
    });
  };

  const invite = () => {
    startInviting(async () => {
      const result = await runAction(() =>
        inviteToSession({ sessionId, inviteeIds }),
      );
      if (result.ok) {
        showToast(
          translate("sessions.invitationsSent", { count: inviteeIds.length }),
        );
        onInvited();
        return;
      }
      showToast(
        result.error === ErrorCode.FORBIDDEN
          ? translate("sessions.inviteNotAllowed")
          : translate(errorMessageKey[result.error]),
      );
    });
  };

  if (buddies.length > 0 && invitableBuddies.length === 0) {
    return (
      <p className="text-muted-foreground">
        {translate("sessions.everyoneInvited")}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <BuddyPicker
        buddies={invitableBuddies}
        selectedIds={selectedIds}
        onToggle={toggleBuddy}
      />
      {invitableBuddies.length > 0 && (
        <Button
          isLoading={isInviting}
          loadingLabel={translate("sessions.sendingInvitations")}
          disabled={inviteeIds.length === 0}
          onClick={invite}
          className="w-full"
        >
          {translate("sessions.sendInvitations", {
            count: inviteeIds.length,
          })}
        </Button>
      )}
    </div>
  );
};
