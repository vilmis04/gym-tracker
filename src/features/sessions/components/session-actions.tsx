"use client";

import {
  Ban,
  CircleCheck,
  Ellipsis,
  Info,
  LogOut,
  Pencil,
  RotateCcw,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { showToast } from "@/components/ui/toast";
import { useMediaQuery } from "@/components/ui/use-media-query";
import { runAction } from "@/lib/actions/run-action";

import {
  cancelSession,
  completeSession,
  leaveSession,
  reopenSession,
} from "../actions";
import {
  getSessionMenuItems,
  getSessionPrimaryAction,
} from "../session-actions";
import { EditSessionDetailsSheet } from "./edit-session-details-sheet";
import { InviteBuddiesSheet } from "./invite-buddies-sheet";
import { getSessionActionFailureMessageKey } from "./session-action-results";
import { SessionConfirmDialog } from "./session-confirm-dialog";
import { SessionDetailsSheet } from "./session-details-sheet";
import { StartSessionButton } from "./start-session-button";
import { useCurrentMinute } from "./use-current-minute";
import { useFormatDuration } from "./use-format-duration";

import type {
  SessionActionsProps,
  SessionMenuItem,
  SessionStatusAction,
  SessionView,
} from "../sessions.types";

/**
 * The session page header's actions (E07-T05), right of the title:
 *
 * - on desktop the main action as a button — **Start session** (primary)
 *   for a planned session, **Complete session** (secondary, as on the
 *   desktop mock-up) for an active one (phones get Start under the header
 *   and Complete in the menu, as on the mobile mock-up);
 * - the "⋯" menu (`getSessionMenuItems()`): **Session details** (time,
 *   location, who's coming; the owner removes people there), the owner's
 *   **Edit details**, **Invite buddies** and **Cancel session**, any
 *   member's **Complete session** and **Reopen session** (completed less
 *   than 7 days ago), and **Leave session** for members who aren't the
 *   owner (moved here from the page's bottom, E07-T04).
 *
 * Complete, Cancel and Leave ask first (`alertdialog`; Complete with a
 * short summary: running time and people). Reopen runs at once, the ⋯
 * button spinning. Every action refreshes the page from the database and
 * confirms with a toast; a change someone made first says "This session has
 * changed…", a reopen after the edit window "This session is locked for
 * editing.". Closing a view returns focus to what opened it (the ⋯ or the
 * Complete button).
 */
export function SessionActions({
  session,
  title,
  buddies,
  recentLocations,
}: SessionActionsProps) {
  const translate = useTranslations();
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const currentMinute = useCurrentMinute();
  const formatDuration = useFormatDuration();
  const [visibleView, setVisibleView] = useState<SessionView | null>(null);
  const [pendingAction, setPendingAction] =
    useState<SessionStatusAction | null>(null);
  const [isPending, startTransition] = useTransition();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const completeButtonRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);

  const primaryAction = getSessionPrimaryAction(session);
  const menuItems = getSessionMenuItems(session, isDesktop);
  const isOpenSession =
    session.status === "planned" || session.status === "active";
  const isBusy = (action: SessionStatusAction) =>
    isPending && pendingAction === action;
  const goingCount = session.participants.filter(
    ({ inviteStatus }) => inviteStatus === "accepted",
  ).length;

  const openView = (view: SessionView, opener: HTMLElement | null) => {
    returnFocusRef.current = opener;
    setVisibleView(view);
  };

  const closeView = (isViewOpen: boolean) => {
    if (!isViewOpen) setVisibleView(null);
  };

  const restoreFocus = (event: Event) => {
    event.preventDefault();
    const opener = returnFocusRef.current;
    (opener?.isConnected ? opener : menuButtonRef.current)?.focus();
  };

  const runStatusAction = (action: SessionStatusAction) => {
    setPendingAction(action);
    startTransition(async () => {
      const result = await runAction(() =>
        STATUS_ACTIONS[action]({ sessionId: session.id }),
      );
      setVisibleView(null);
      showToast(
        result.ok
          ? translate(STATUS_ACTION_SUCCESS_KEYS[action], { title })
          : translate(getSessionActionFailureMessageKey(result.error)),
      );
    });
  };

  const selectMenuItem = (item: SessionMenuItem) => {
    if (item === "reopen") {
      returnFocusRef.current = menuButtonRef.current;
      runStatusAction("reopen");
      return;
    }
    openView(MENU_ITEM_VIEWS[item], menuButtonRef.current);
  };

  return (
    <div className="flex items-center gap-2">
      {primaryAction === "start" && (
        <StartSessionButton
          sessionId={session.id}
          title={title}
          className="hidden lg:inline-flex"
        />
      )}
      {primaryAction === "complete" && (
        <Button
          ref={completeButtonRef}
          variant="secondary"
          size="sm"
          onClick={() => openView("complete", completeButtonRef.current)}
          className="hidden lg:inline-flex"
        >
          {translate("sessions.completeSession")}
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger ref={menuButtonRef} asChild>
          <Button
            variant="ghost"
            size="icon"
            isLoading={isBusy("reopen")}
            loadingLabel={translate("sessions.reopeningSession")}
            aria-label={
              isBusy("reopen")
                ? undefined
                : translate("sessions.sessionActions")
            }
          >
            {!isBusy("reopen") && (
              <Ellipsis aria-hidden="true" size={20} strokeWidth={1.5} />
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          {menuItems.map((item) => {
            const { icon: Icon, labelKey, isDestructive } = MENU_ITEMS[item];
            return (
              <DropdownMenuItem
                key={item}
                variant={isDestructive ? "destructive" : "default"}
                onSelect={() => selectMenuItem(item)}
              >
                <Icon aria-hidden="true" size={20} strokeWidth={1.5} />
                {translate(labelKey)}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
      <SessionDetailsSheet
        session={session}
        title={title}
        canRemove={session.viewer.isOwner && isOpenSession}
        isOpen={visibleView === "details"}
        onOpenChange={closeView}
        onCloseAutoFocus={restoreFocus}
      />
      {session.viewer.isOwner && (
        <>
          <EditSessionDetailsSheet
            session={session}
            recentLocations={recentLocations}
            isOpen={visibleView === "editDetails"}
            onOpenChange={closeView}
            onCloseAutoFocus={restoreFocus}
          />
          <InviteBuddiesSheet
            sessionId={session.id}
            participants={session.participants}
            buddies={buddies}
            isOpen={visibleView === "inviteBuddies"}
            onOpenChange={closeView}
            onCloseAutoFocus={restoreFocus}
          />
        </>
      )}
      <SessionConfirmDialog
        isOpen={visibleView === "complete"}
        onOpenChange={closeView}
        onCloseAutoFocus={restoreFocus}
        title={translate("sessions.completeSessionTitle")}
        description={translate("sessions.completeSessionDescription", {
          title,
        })}
        dismissLabel={translate("sessions.keepGoing")}
        confirmLabel={translate("sessions.complete")}
        isPending={isBusy("complete")}
        pendingLabel={translate("sessions.completingSession")}
        onConfirm={() => runStatusAction("complete")}
      >
        <p className="font-medium">
          {[
            currentMinute === null || session.startedAt === null
              ? null
              : formatDuration(
                  currentMinute.getTime() -
                    new Date(session.startedAt).getTime(),
                ),
            translate("sessions.peopleCount", { count: goingCount }),
          ]
            .filter((part) => part !== null)
            .join(" · ")}
        </p>
      </SessionConfirmDialog>
      <SessionConfirmDialog
        isOpen={visibleView === "cancel"}
        onOpenChange={closeView}
        onCloseAutoFocus={restoreFocus}
        title={translate("sessions.cancelSessionTitle")}
        description={translate("sessions.cancelSessionDescription", { title })}
        dismissLabel={translate("sessions.keepSession")}
        confirmLabel={translate("sessions.cancelSession")}
        confirmVariant="destructive"
        isPending={isBusy("cancel")}
        pendingLabel={translate("sessions.cancellingSession")}
        onConfirm={() => runStatusAction("cancel")}
      />
      <SessionConfirmDialog
        isOpen={visibleView === "leave"}
        onOpenChange={closeView}
        onCloseAutoFocus={restoreFocus}
        title={translate("sessions.leaveSessionTitle")}
        description={translate("sessions.leaveSessionDescription", { title })}
        confirmLabel={translate("sessions.leave")}
        confirmVariant="destructive"
        isPending={isBusy("leave")}
        pendingLabel={translate("sessions.leavingSession")}
        onConfirm={() => runStatusAction("leave")}
      />
    </div>
  );
}

const DESKTOP_MEDIA_QUERY = "(min-width: 1024px)";

const STATUS_ACTIONS = {
  complete: completeSession,
  reopen: reopenSession,
  cancel: cancelSession,
  leave: leaveSession,
} as const satisfies Record<SessionStatusAction, unknown>;

const STATUS_ACTION_SUCCESS_KEYS = {
  complete: "sessions.sessionCompleted",
  reopen: "sessions.sessionReopened",
  cancel: "sessions.sessionCancelled",
  leave: "sessions.sessionLeft",
} as const satisfies Record<SessionStatusAction, string>;

// Every item but Reopen (which runs at once) opens a view of its own.
const MENU_ITEM_VIEWS = {
  details: "details",
  editDetails: "editDetails",
  inviteBuddies: "inviteBuddies",
  complete: "complete",
  leave: "leave",
  cancel: "cancel",
} as const satisfies Record<Exclude<SessionMenuItem, "reopen">, SessionView>;

const MENU_ITEMS = {
  details: {
    icon: Info,
    labelKey: "sessions.sessionDetails",
    isDestructive: false,
  },
  editDetails: {
    icon: Pencil,
    labelKey: "sessions.editDetails",
    isDestructive: false,
  },
  inviteBuddies: {
    icon: UserPlus,
    labelKey: "sessions.inviteBuddies",
    isDestructive: false,
  },
  complete: {
    icon: CircleCheck,
    labelKey: "sessions.completeSession",
    isDestructive: false,
  },
  reopen: {
    icon: RotateCcw,
    labelKey: "sessions.reopenSession",
    isDestructive: false,
  },
  leave: {
    icon: LogOut,
    labelKey: "sessions.leaveSession",
    isDestructive: true,
  },
  cancel: {
    icon: Ban,
    labelKey: "sessions.cancelSession",
    isDestructive: true,
  },
} as const satisfies Record<
  SessionMenuItem,
  { icon: LucideIcon; labelKey: string; isDestructive: boolean }
>;
