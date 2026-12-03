"use client";

import { RefreshCw } from "lucide-react";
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
  DialogTrigger,
} from "@/components/ui/dialog";

import type { RegenerateInviteDialogProps } from "../buddies.types";

/**
 * **Regenerate link** and its confirmation (E05-T05): a new code makes every
 * link and QR code shared before invalid, which can't be undone, so it asks
 * first. Closing the dialog returns focus to the button, which shows a
 * spinner while the new link is made.
 */
export function RegenerateInviteDialog({
  isRegenerating,
  onConfirm,
}: RegenerateInviteDialogProps) {
  const translate = useTranslations("buddies");

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          isLoading={isRegenerating}
          className="self-start"
        >
          {!isRegenerating && (
            <RefreshCw aria-hidden="true" size={18} strokeWidth={1.5} />
          )}
          {translate("regenerateInviteLink")}
        </Button>
      </DialogTrigger>
      <DialogContent role="alertdialog">
        <DialogHeader>
          <DialogTitle>{translate("regenerateInviteTitle")}</DialogTitle>
          <DialogDescription>
            {translate("regenerateInviteDescription")}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">{translate("cancel")}</Button>
          </DialogClose>
          <DialogClose asChild>
            <Button onClick={onConfirm}>{translate("regenerate")}</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
