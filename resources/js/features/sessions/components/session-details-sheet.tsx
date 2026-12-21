import { UserPlus } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

import { SessionOverview } from "./session-overview";

import type {
  SessionDetailsSheetProps,
  SessionParticipant,
} from "../sessions.types";

/**
 * **Participants and details** from the header's ⋯ (E07-T05; on phones the
 * participants and location live here, as the scope puts them): when and
 * where, and the participants. The owner of a session that isn't cancelled
 * or locked (E07-T06) removes participants here ("Remove participant?", destructive) and, while
 * it is planned or active, opens **Invite buddies**.
 */
export function SessionDetailsSheet({
  session,
  isOpen,
  onOpenChange,
  onCloseAutoFocus,
  canManage,
  onInvite,
  onRemove,
}: SessionDetailsSheetProps) {
  const translate = useTranslations("sessions");
  // Kept after the dialog closes: the removal starts once it has closed.
  const [participantToRemove, setParticipantToRemove] =
    useState<SessionParticipant | null>(null);
  const [isRemoveDialogOpen, setIsRemoveDialogOpen] = useState(false);

  const confirmRemoval = (participant: SessionParticipant) => {
    setParticipantToRemove(participant);
    setIsRemoveDialogOpen(true);
  };
  const contentRef = useRef<HTMLDivElement>(null);
  const isOpenSession =
    session.status === "planned" || session.status === "active";

  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetContent
        ref={contentRef}
        aria-describedby={undefined}
        // The sheet itself, not its first remove button.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          contentRef.current?.focus();
        }}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <SheetHeader className="min-h-11 justify-center">
          <SheetTitle>{translate("sessionDetails")}</SheetTitle>
        </SheetHeader>
        <SessionOverview
          session={session}
          onRemove={canManage ? confirmRemoval : undefined}
        />
        {canManage && isOpenSession && (
          <Button variant="secondary" onClick={onInvite} className="w-full">
            <UserPlus aria-hidden="true" size={20} strokeWidth={1.5} />
            {translate("inviteBuddies")}
          </Button>
        )}
        <ConfirmDialog
          isOpen={isRemoveDialogOpen}
          onOpenChange={setIsRemoveDialogOpen}
          title={translate("removeParticipantTitle")}
          description={translate("removeParticipantDescription", {
            name: participantToRemove?.user.displayName ?? "",
          })}
          confirmLabel={translate("remove")}
          onConfirmed={() => {
            if (participantToRemove !== null) onRemove(participantToRemove);
          }}
        />
      </SheetContent>
    </Sheet>
  );
}
