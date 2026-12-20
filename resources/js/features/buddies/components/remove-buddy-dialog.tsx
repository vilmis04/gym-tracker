import { useTranslations } from "use-intl";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";

import type { RemoveBuddyDialogProps } from "../buddies.types";

/**
 * "Remove buddy?" (E05-T04): says that the other user loses you too and that
 * past sessions together stay, then **Cancel** / **Remove** (destructive).
 * The removal starts once the dialog has closed (the row it opened from
 * disappears with it); cancelling returns focus to the row's ⋯ button.
 */
export function RemoveBuddyDialog({
  name,
  isOpen,
  onOpenChange,
  onConfirmed,
  returnFocusRef,
}: RemoveBuddyDialogProps) {
  const translate = useTranslations("buddies");

  return (
    <ConfirmDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={translate("removeBuddyTitle")}
      description={translate("removeBuddyDescription", { name })}
      confirmLabel={translate("remove")}
      onConfirmed={onConfirmed}
      returnFocusRef={returnFocusRef}
    />
  );
}
