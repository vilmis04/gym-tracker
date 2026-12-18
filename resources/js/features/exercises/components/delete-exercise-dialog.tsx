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

import type { DeleteExerciseDialogProps } from "../library.types";

/**
 * "Delete exercise?" (E06-T07), like "Remove buddy?": says it leaves the
 * catalog for everyone and can't be undone, then **Cancel** / **Delete**
 * (destructive). The delete starts once the dialog has closed, so its
 * focus trap doesn't fight the page; cancelling returns focus to **Delete**.
 */
export function DeleteExerciseDialog({
  name,
  isOpen,
  onOpenChange,
  onConfirmed,
}: DeleteExerciseDialogProps) {
  const translate = useTranslations("exercises");
  const isConfirmedRef = useRef(false);

  const confirm = () => {
    isConfirmedRef.current = true;
    onOpenChange(false);
  };

  const finishClosing = (event: Event) => {
    if (!isConfirmedRef.current) return;
    event.preventDefault();
    isConfirmedRef.current = false;
    onConfirmed();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent role="alertdialog" onCloseAutoFocus={finishClosing}>
        <DialogHeader>
          <DialogTitle>{translate("deleteExerciseTitle")}</DialogTitle>
          <DialogDescription>
            {translate("deleteExerciseDescription", { name })}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">{translate("cancel")}</Button>
          </DialogClose>
          <Button variant="destructive" onClick={confirm}>
            {translate("deleteExerciseConfirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
