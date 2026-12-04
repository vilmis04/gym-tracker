"use client";

import { useTranslations } from "next-intl";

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

import type { SessionConfirmDialogProps } from "../sessions.types";

/**
 * The confirmation before a session action (E07-T05: complete, cancel,
 * leave, remove a participant), like Remove buddy's (E05-T04): a centered
 * `alertdialog` with a dismiss button and the action. The action's button
 * spins while it runs (the dialog stays open, so the result is announced
 * where focus is); the caller closes the dialog when it is done.
 */
export function SessionConfirmDialog({
  isOpen,
  onOpenChange,
  title,
  description,
  dismissLabel,
  confirmLabel,
  confirmVariant = "primary",
  isPending,
  pendingLabel,
  onConfirm,
  onCloseAutoFocus,
  children,
}: SessionConfirmDialogProps) {
  const translate = useTranslations("sessions");

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent role="alertdialog" onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">
              {dismissLabel ?? translate("cancel")}
            </Button>
          </DialogClose>
          <Button
            variant={confirmVariant}
            isLoading={isPending}
            loadingLabel={pendingLabel}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
