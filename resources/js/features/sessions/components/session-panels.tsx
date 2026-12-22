import { useTranslations } from "use-intl";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";

import { EditSessionSheet } from "./edit-session-sheet";
import { InviteBuddiesSheet } from "./invite-buddies-sheet";
import { SessionDetailsSheet } from "./session-details-sheet";

import type { SessionPanel, SessionPanelsProps } from "../sessions.types";

/**
 * The sheets and confirmations SessionControls opens, which loads them on
 * demand (E10-T03).
 */
export function SessionPanels({
  session,
  title,
  isOwner,
  isEditable,
  panel,
  onPanelOpenChange,
  onCloseAutoFocus,
  buddies,
  recentLocations,
  completeSummary,
  onStatusAction,
  onRemove,
  onLeave,
}: SessionPanelsProps) {
  const translate = useTranslations("sessions");
  const isPanelOpen = (name: SessionPanel) =>
    panel.name === name && panel.isOpen;
  const changePanelOpen = (name: SessionPanel) => (isOpen: boolean) =>
    onPanelOpenChange(name, isOpen);

  return (
    <>
      <SessionDetailsSheet
        session={session}
        isOpen={isPanelOpen("details")}
        onOpenChange={changePanelOpen("details")}
        onCloseAutoFocus={onCloseAutoFocus}
        canManage={isOwner && isEditable}
        onInvite={() => changePanelOpen("invite")(true)}
        onRemove={onRemove}
      />
      {isOwner && (
        <>
          <EditSessionSheet
            session={session}
            isOpen={isPanelOpen("edit")}
            onOpenChange={changePanelOpen("edit")}
            onCloseAutoFocus={onCloseAutoFocus}
            recentLocations={recentLocations}
          />
          <InviteBuddiesSheet
            session={session}
            isOpen={isPanelOpen("invite")}
            onOpenChange={changePanelOpen("invite")}
            onCloseAutoFocus={onCloseAutoFocus}
            buddies={buddies}
          />
          <ConfirmDialog
            isOpen={isPanelOpen("cancel")}
            onOpenChange={changePanelOpen("cancel")}
            title={translate("cancelSessionTitle")}
            description={translate("cancelSessionDescription")}
            cancelLabel={translate("keepSession")}
            confirmLabel={translate("cancelSession")}
            onConfirmed={() => onStatusAction("cancel")}
            returnFocusRef={panel.returnFocusRef}
          />
        </>
      )}
      <ConfirmDialog
        isOpen={isPanelOpen("complete")}
        onOpenChange={changePanelOpen("complete")}
        title={translate("completeSessionTitle")}
        description={translate("completeSessionDescription")}
        cancelLabel={translate("keepTraining")}
        confirmLabel={translate("complete")}
        confirmVariant="primary"
        onConfirmed={() => onStatusAction("complete")}
        returnFocusRef={panel.returnFocusRef}
      >
        <p className="text-base font-medium tabular-nums">{completeSummary}</p>
      </ConfirmDialog>
      <ConfirmDialog
        isOpen={isPanelOpen("leave")}
        onOpenChange={changePanelOpen("leave")}
        title={translate("leaveSessionTitle")}
        description={translate("leaveSessionDescription", { title })}
        confirmLabel={translate("leave")}
        onConfirmed={onLeave}
        returnFocusRef={panel.returnFocusRef}
      />
    </>
  );
}
