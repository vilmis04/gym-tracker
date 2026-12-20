import { router } from "@inertiajs/react";
import { type FormEvent, useEffect, useId, useMemo, useState } from "react";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { showToast } from "@/components/ui/toast";
import { type ErrorCode, errorMessageKey } from "@/lib/errors";

import { inviteBuddiesToSession } from "../session-actions";
import { BuddyPicker } from "./buddy-picker";
import { getOutdatedSessionMessageKey } from "./session-action-results";

import type {
  InviteBuddiesFormProps,
  InviteBuddiesSheetProps,
} from "../sessions.types";

/**
 * The owner's **Invite buddies** (E07-T05): the new session form's buddy
 * chips, without the buddies already in the session or invited. The
 * buddies load when the sheet opens (an optional prop of the page).
 * Inviting reloads the page with a toast; someone who stopped being a
 * buddy meanwhile fails the invite (all or nothing) and the list reloads.
 */
export function InviteBuddiesSheet({
  session,
  isOpen,
  onOpenChange,
  onCloseAutoFocus,
  buddies,
}: InviteBuddiesSheetProps) {
  const translate = useTranslations("sessions");
  const isLoaded = buddies !== undefined;

  useEffect(() => {
    if (isOpen && !isLoaded) router.reload({ only: ["buddies"] });
  }, [isOpen, isLoaded]);

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent
        aria-describedby={undefined}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <SheetHeader className="min-h-11 justify-center">
          <SheetTitle>{translate("inviteBuddies")}</SheetTitle>
        </SheetHeader>
        {buddies === undefined ? (
          <div
            role="status"
            aria-label={translate("loadingBuddies")}
            className="flex flex-wrap gap-2"
          >
            {LOADING_CHIP_KEYS.map((key) => (
              <Skeleton key={key} className="h-11 w-28 rounded-full" />
            ))}
          </div>
        ) : (
          <InviteBuddiesForm
            session={session}
            buddies={buddies}
            onInvited={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

const InviteBuddiesForm = ({
  session,
  buddies,
  onInvited,
}: InviteBuddiesFormProps) => {
  const translate = useTranslations("sessions");
  const translateRoot = useTranslations();
  const labelId = useId();
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<ErrorCode | null>(null);

  // Whoever is in or invited already; someone who declined, left or was
  // removed can be invited again.
  const invitableBuddies = useMemo(() => {
    const presentIds = new Set(
      session.participants
        .filter(
          ({ inviteStatus }) =>
            inviteStatus === "invited" || inviteStatus === "accepted",
        )
        .map(({ user }) => user.id),
    );
    return buddies.filter(({ user }) => !presentIds.has(user.id));
  }, [session.participants, buddies]);
  const chosenIds = useMemo(
    () =>
      invitableBuddies
        .map(({ user }) => user.id)
        .filter((buddyId) => selectedIds.has(buddyId)),
    [invitableBuddies, selectedIds],
  );

  const toggleBuddy = (buddyId: string) =>
    setSelectedIds((current) => {
      const next = new Set(current);
      if (!next.delete(buddyId)) next.add(buddyId);
      return next;
    });

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSending || chosenIds.length === 0) return;
    setIsSending(true);
    setSendError(null);
    const result = await inviteBuddiesToSession({
      sessionId: session.id,
      buddyIds: chosenIds,
    });
    if (result.ok) {
      showToast(translate("invitationsSent", { count: chosenIds.length }));
      onInvited();
      router.reload();
      return;
    }
    setIsSending(false);
    if (result.error === "FORBIDDEN") {
      showToast(translateRoot("newSession.notBuddy"));
      router.reload({ only: ["buddies"] });
      return;
    }
    const outdatedMessageKey = getOutdatedSessionMessageKey(result.error);
    if (outdatedMessageKey !== null) {
      showToast(translateRoot(outdatedMessageKey));
      onInvited();
      router.reload();
      return;
    }
    setSendError(result.error);
  };

  if (buddies.length > 0 && invitableBuddies.length === 0) {
    return (
      <p className="text-base text-muted-foreground">
        {translate("everyoneInvited")}
      </p>
    );
  }

  return (
    <form noValidate onSubmit={send} className="flex flex-col gap-6">
      <span id={labelId} className="sr-only">
        {translate("inviteBuddies")}
      </span>
      <BuddyPicker
        buddies={invitableBuddies}
        selectedIds={selectedIds}
        onToggle={toggleBuddy}
        labelId={labelId}
      />
      {sendError !== null && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {translateRoot(errorMessageKey[sendError])}
        </p>
      )}
      {invitableBuddies.length > 0 && (
        <Button
          type="submit"
          size="lg"
          disabled={chosenIds.length === 0}
          isLoading={isSending}
          loadingLabel={translate("sendingInvitations")}
          className="w-full"
        >
          {translate("invite")}
        </Button>
      )}
    </form>
  );
};

const LOADING_CHIP_KEYS = ["first", "second", "third"];
