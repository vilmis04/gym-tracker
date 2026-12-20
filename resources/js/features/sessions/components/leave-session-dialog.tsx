import { useRef } from "react";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import type { LeaveSessionDialogProps } from "../sessions.types";

/**
 * "Leave this session?" (E07-T04): says that the session disappears for
 * the user and that the sets they logged stay theirs, then **Cancel** /
 * **Leave** (destructive).
 *
 * As RemoveBuddyDialog: leaving starts once the dialog has closed
 * (`onCloseAutoFocus`), so its focus trap is gone before the page
 * navigates; cancelling returns focus to the ⋯ button (the menu item that
 * opened the dialog is gone).
 */
export function LeaveSessionDialog({
  title,
  isOpen,
  onOpenChange,
  onConfirmed,
  returnFocusRef,
}: LeaveSessionDialogProps) {
  const translate = useTranslations("sessions");
  const isConfirmedRef = useRef(false);

  const confirm = () => {
    isConfirmedRef.current = true;
    onOpenChange(false);
  };

  const finishClosing = (event: Event) => {
    event.preventDefault();
    if (!isConfirmedRef.current) {
      returnFocusRef.current?.focus();
      return;
    }
    isConfirmedRef.current = false;
    onConfirmed();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent role="alertdialog" onCloseAutoFocus={finishClosing}>
        <DialogHeader>
          <DialogTitle>{translate("leaveSessionTitle")}</DialogTitle>
          <DialogDescription>
            {translate("leaveSessionDescription", { title })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">{translate("cancel")}</Button>
          </DialogClose>
          <Button variant="destructive" onClick={confirm}>
            {translate("leave")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
