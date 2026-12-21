import {
  Ban,
  CircleCheck,
  LogOut,
  Pencil,
  Play,
  RotateCcw,
  UserPlus,
  Users,
} from "lucide-react";
import { type RefObject, useRef, useState } from "react";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

import { EditSessionSheet } from "./edit-session-sheet";
import { InviteBuddiesSheet } from "./invite-buddies-sheet";
import { SessionActionsMenu } from "./session-actions-menu";
import { SessionDetailsSheet } from "./session-details-sheet";

import type {
  SessionControlsProps,
  SessionMenuItem,
  SessionPanel,
  SessionPanelState,
} from "../sessions.types";

/**
 * A member's controls in the session page header (E07-T05): from 1024 px a
 * **Complete session** button while the session is active (as the desktop
 * mock-up), and the ⋯ menu with what the reader may do:
 *
 * - any member: **Start session** (planned), **Complete session** (active,
 *   confirmed with a short summary), **Reopen session** (completed, inside
 *   the edit window), **Participants and details**;
 * - the owner: **Edit details** (while editable), **Invite buddies**
 *   and **Cancel session** (planned or active; confirmed);
 * - everyone else: **Leave session** (while editable; confirmed; E07-T04).
 *
 * A cancelled session and a locked one (completed more than 7 days ago,
 * E07-T06) are read-only: only their details. Closing a sheet or
 * cancelling a confirmation returns focus to the button that opened it.
 */
export function SessionControls({
  session,
  title,
  isOwner,
  canReopen,
  isLocked,
  buddies,
  recentLocations,
  completeSummary,
  pendingAction,
  onStatusAction,
  onRemove,
  onLeave,
}: SessionControlsProps) {
  const translate = useTranslations("sessions");
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const completeButtonRef = useRef<HTMLButtonElement>(null);
  // Kept once closed, so focus can still return to its opener.
  const [panel, setPanel] = useState<SessionPanelState | null>(null);
  const { status } = session;
  const isOpenSession = status === "planned" || status === "active";
  const isEditable = status !== "cancelled" && !isLocked;

  const open = (
    name: SessionPanel,
    returnFocusRef: RefObject<HTMLElement | null> = menuButtonRef,
  ) => setPanel({ name, isOpen: true, returnFocusRef });

  const changeOpen = (name: SessionPanel) => (isOpen: boolean) => {
    if (isOpen) {
      open(name);
      return;
    }
    setPanel((current) =>
      current?.name === name ? { ...current, isOpen: false } : current,
    );
  };

  const isPanelOpen = (name: SessionPanel) =>
    panel?.name === name && panel.isOpen;
  const returnFocusRef = panel?.returnFocusRef ?? menuButtonRef;

  const returnFocus = (event: Event) => {
    event.preventDefault();
    returnFocusRef.current?.focus();
  };

  const items: SessionMenuItem[] = [];
  if (status === "planned") {
    items.push({
      key: "start",
      label: translate("startSession"),
      icon: Play,
      onSelect: () => onStatusAction("start"),
    });
  }
  if (status === "active") {
    items.push({
      key: "complete",
      label: translate("completeSession"),
      icon: CircleCheck,
      onSelect: () => open("complete"),
    });
  }
  if (status === "completed" && canReopen) {
    items.push({
      key: "reopen",
      label: translate("reopenSession"),
      icon: RotateCcw,
      onSelect: () => onStatusAction("reopen"),
    });
  }
  items.push({
    key: "details",
    label: translate("sessionDetails"),
    icon: Users,
    onSelect: () => open("details"),
  });
  if (isOwner && isEditable) {
    items.push({
      key: "edit",
      label: translate("editDetails"),
      icon: Pencil,
      onSelect: () => open("edit"),
    });
  }
  if (isOwner && isOpenSession) {
    items.push(
      {
        key: "invite",
        label: translate("inviteBuddies"),
        icon: UserPlus,
        onSelect: () => open("invite"),
      },
      {
        key: "cancel",
        label: translate("cancelSession"),
        icon: Ban,
        onSelect: () => open("cancel"),
        isDestructive: true,
      },
    );
  }
  if (!isOwner && isEditable) {
    items.push({
      key: "leave",
      label: translate("leaveSession"),
      icon: LogOut,
      onSelect: () => open("leave"),
      isDestructive: true,
    });
  }

  return (
    <>
      {status === "active" && (
        <Button
          ref={completeButtonRef}
          variant="secondary"
          onClick={() => open("complete", completeButtonRef)}
          isLoading={pendingAction === "complete"}
          loadingLabel={translate("completing")}
          className="hidden lg:inline-flex"
        >
          {translate("completeSession")}
        </Button>
      )}
      <SessionActionsMenu items={items} triggerRef={menuButtonRef} />
      <SessionDetailsSheet
        session={session}
        isOpen={isPanelOpen("details")}
        onOpenChange={changeOpen("details")}
        onCloseAutoFocus={returnFocus}
        canManage={isOwner && isEditable}
        onInvite={() => open("invite")}
        onRemove={onRemove}
      />
      {isOwner && (
        <>
          <EditSessionSheet
            session={session}
            isOpen={isPanelOpen("edit")}
            onOpenChange={changeOpen("edit")}
            onCloseAutoFocus={returnFocus}
            recentLocations={recentLocations}
          />
          <InviteBuddiesSheet
            session={session}
            isOpen={isPanelOpen("invite")}
            onOpenChange={changeOpen("invite")}
            onCloseAutoFocus={returnFocus}
            buddies={buddies}
          />
          <ConfirmDialog
            isOpen={isPanelOpen("cancel")}
            onOpenChange={changeOpen("cancel")}
            title={translate("cancelSessionTitle")}
            description={translate("cancelSessionDescription")}
            cancelLabel={translate("keepSession")}
            confirmLabel={translate("cancelSession")}
            onConfirmed={() => onStatusAction("cancel")}
            returnFocusRef={returnFocusRef}
          />
        </>
      )}
      <ConfirmDialog
        isOpen={isPanelOpen("complete")}
        onOpenChange={changeOpen("complete")}
        title={translate("completeSessionTitle")}
        description={translate("completeSessionDescription")}
        cancelLabel={translate("keepTraining")}
        confirmLabel={translate("complete")}
        confirmVariant="primary"
        onConfirmed={() => onStatusAction("complete")}
        returnFocusRef={returnFocusRef}
      >
        <p className="text-base font-medium tabular-nums">{completeSummary}</p>
      </ConfirmDialog>
      <ConfirmDialog
        isOpen={isPanelOpen("leave")}
        onOpenChange={changeOpen("leave")}
        title={translate("leaveSessionTitle")}
        description={translate("leaveSessionDescription", { title })}
        confirmLabel={translate("leave")}
        onConfirmed={onLeave}
        returnFocusRef={returnFocusRef}
      />
    </>
  );
}
