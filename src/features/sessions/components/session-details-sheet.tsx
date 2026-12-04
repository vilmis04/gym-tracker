"use client";

import { CalendarClock, MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { showToast } from "@/components/ui/toast";
import { runAction } from "@/lib/actions/run-action";
import { useFormat } from "@/lib/i18n/format/use-format";

import { removeSessionParticipant } from "../actions";
import { getSessionStart } from "../session-start";
import { getSessionActionFailureMessageKey } from "./session-action-results";
import { SessionConfirmDialog } from "./session-confirm-dialog";
import { SessionParticipantList } from "./session-participant-list";

import type {
  SessionDetailsSheetProps,
  SessionParticipant,
} from "../sessions.types";

/**
 * The session's details view (E07-T05; the ⋯ menu's **Session details**): a
 * bottom sheet on phones, the right-hand panel on desktop, with when it
 * starts (or started), the location and **Who's coming**. The scope puts
 * participants and location here on mobile; desktop shows "with Jonas and
 * Ona" under the title as well.
 *
 * The owner of a planned or running session (`canRemove`) removes people
 * here: a row's ⋯ → **Remove from session** → an `alertdialog` → the row
 * shows "Removed" after the refresh, with a toast.
 */
export function SessionDetailsSheet({
  session,
  title,
  canRemove,
  isOpen,
  onOpenChange,
  onCloseAutoFocus,
}: SessionDetailsSheetProps) {
  const translate = useTranslations();
  const format = useFormat();
  const [participantToRemove, setParticipantToRemove] =
    useState<SessionParticipant | null>(null);
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);
  const [isRemoving, startRemoving] = useTransition();
  const removeButtonRef = useRef<HTMLElement | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  const askToRemove = (
    participant: SessionParticipant,
    menuButton: HTMLElement | null,
  ) => {
    removeButtonRef.current = menuButton;
    setParticipantToRemove(participant);
  };

  const remove = () => {
    if (participantToRemove === null) return;
    const { user } = participantToRemove;
    setRemovingUserId(user.id);
    startRemoving(async () => {
      const result = await runAction(() =>
        removeSessionParticipant({ sessionId: session.id, userId: user.id }),
      );
      setParticipantToRemove(null);
      setRemovingUserId(null);
      showToast(
        result.ok
          ? translate("sessions.participantRemovedFromSession", {
              name: user.displayName,
            })
          : translate(getSessionActionFailureMessageKey(result.error)),
      );
    });
  };

  // Back to the row's ⋯, or (gone with the removal) the sheet itself.
  const restoreFocusAfterRemoval = (event: Event) => {
    event.preventDefault();
    const menuButton = removeButtonRef.current;
    if (menuButton?.isConnected) menuButton.focus();
    else contentRef.current?.focus();
  };

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent
        ref={contentRef}
        aria-describedby={undefined}
        // Focus the sheet, not the first row's ⋯ (screen readers start at
        // its title).
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          contentRef.current?.focus();
        }}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <SheetHeader className="min-h-11 justify-center">
          <SheetTitle>{translate("sessions.sessionDetails")}</SheetTitle>
        </SheetHeader>
        <ul className="flex flex-col gap-2 text-muted-foreground">
          <li className="flex items-center gap-2.5">
            <CalendarClock {...FACT_ICON_PROPS} />
            {format.dateTime(getSessionStart(session))}
          </li>
          {session.location !== null && (
            <li className="flex items-center gap-2.5">
              <MapPin {...FACT_ICON_PROPS} />
              <span className="min-w-0 break-words">{session.location}</span>
            </li>
          )}
        </ul>
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">
            {translate("sessions.whosComing")}
          </h2>
          <SessionParticipantList
            participants={session.participants}
            onRemove={canRemove ? askToRemove : undefined}
            removingUserId={isRemoving ? removingUserId : null}
          />
        </section>
        <SessionConfirmDialog
          isOpen={participantToRemove !== null}
          onOpenChange={(isDialogOpen) => {
            if (!isDialogOpen) setParticipantToRemove(null);
          }}
          title={translate("sessions.removeParticipantTitle")}
          description={translate("sessions.removeParticipantDescription", {
            name: participantToRemove?.user.displayName ?? "",
            title,
          })}
          confirmLabel={translate("sessions.remove")}
          confirmVariant="destructive"
          isPending={isRemoving}
          pendingLabel={translate("sessions.removingParticipant", {
            name: participantToRemove?.user.displayName ?? "",
          })}
          onConfirm={remove}
          onCloseAutoFocus={restoreFocusAfterRemoval}
        />
      </SheetContent>
    </Sheet>
  );
}

const FACT_ICON_PROPS = {
  "aria-hidden": true,
  size: 20,
  strokeWidth: 1.5,
  className: "shrink-0",
} as const;
