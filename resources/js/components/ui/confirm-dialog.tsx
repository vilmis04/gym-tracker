import { useRef } from "react";
import { useTranslations } from "use-intl";

import { Button } from "./button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./dialog";

import type { ConfirmDialogProps } from "./confirm-dialog.types";

/**
 * A confirmation before an action (an `alertdialog`): the question, what
 * happens, then **Cancel** and the confirm button ("Remove buddy?", "Leave
 * this session?", "Complete this session?").
 *
 * The action starts once the dialog has closed (`onCloseAutoFocus`): while
 * it is open its focus trap would pull focus back from the page, and what
 * opened it may disappear with the action. Cancelling returns focus to
 * `returnFocusRef` when given (the menu item that opened the dialog is
 * gone), else to what had focus when it opened (Radix only returns it to a
 * DialogTrigger, which a dialog opened from state has none of).
 */
export function ConfirmDialog({
  isOpen,
  onOpenChange,
  title,
  description,
  children,
  confirmLabel,
  cancelLabel,
  confirmVariant = "destructive",
  onConfirmed,
  returnFocusRef,
}: ConfirmDialogProps) {
  const translate = useTranslations("ui");
  const isConfirmedRef = useRef(false);
  const openerRef = useRef<HTMLElement | null>(null);

  // Before focus moves into the dialog: what had it, to give it back.
  const rememberOpener = () => {
    openerRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
  };

  const confirm = () => {
    isConfirmedRef.current = true;
    onOpenChange(false);
  };

  const finishClosing = (event: Event) => {
    event.preventDefault();
    if (isConfirmedRef.current) {
      isConfirmedRef.current = false;
      onConfirmed();
      return;
    }
    (returnFocusRef ?? openerRef).current?.focus();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent
        role="alertdialog"
        onOpenAutoFocus={rememberOpener}
        onCloseAutoFocus={finishClosing}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">
              {cancelLabel ?? translate("cancel")}
            </Button>
          </DialogClose>
          <Button variant={confirmVariant} onClick={confirm}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
