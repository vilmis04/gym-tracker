"use client";

import { useTranslations } from "next-intl";
import { useRef } from "react";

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

import type { RemoveBuddyDialogProps } from "../buddies.types";

/**
 * "Remove buddy?" (E05-T04): says that the other user loses you too and that
 * past sessions together stay, then **Cancel** / **Remove** (destructive).
 *
 * The removal starts once the dialog has closed (`onCloseAutoFocus`): while
 * it is open its focus trap would pull focus back from the page, and the
 * row it opened from disappears with the removal. Cancelling returns focus
 * to the row's ⋯ button (the menu item that opened the dialog is gone).
 */
export function RemoveBuddyDialog({
  name,
  isOpen,
  onOpenChange,
  onConfirmed,
  returnFocusRef,
}: RemoveBuddyDialogProps) {
  const translate = useTranslations("buddies");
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
          <DialogTitle>{translate("removeBuddyTitle")}</DialogTitle>
          <DialogDescription>
            {translate("removeBuddyDescription", { name })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">{translate("cancel")}</Button>
          </DialogClose>
          <Button variant="destructive" onClick={confirm}>
            {translate("remove")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
