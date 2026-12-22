import { useTranslations } from "use-intl";

import { createLazyModule } from "@/lib/lazy/create-lazy-module";
import { useLazyModule } from "@/lib/lazy/use-lazy-module";

import { showToast } from "./toast";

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
 *
 * Its code loads once the page rests or when first opened (E10-T03).
 */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const { isOpen, onOpenChange } = props;
  const translate = useTranslations("ui");
  const dialog = useLazyModule(confirmDialogContent, {
    isNeeded: isOpen,
    onFailure: () => {
      onOpenChange(false);
      showToast(translate("loadFailed"));
    },
  });

  return dialog === undefined ? null : (
    <dialog.ConfirmDialogContent {...props} />
  );
}

const confirmDialogContent = createLazyModule(
  () => import("./confirm-dialog-content"),
);
