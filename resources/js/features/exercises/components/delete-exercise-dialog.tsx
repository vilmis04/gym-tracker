import { useTranslations } from "use-intl";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";

import type { DeleteExerciseDialogProps } from "../library.types";

/**
 * "Delete exercise?" (E06-T07), like "Remove buddy?": says it leaves the
 * catalog for everyone and can't be undone, then **Cancel** / **Delete**
 * (destructive). The delete starts once the dialog has closed;
 * cancelling returns focus to **Delete**.
 */
export function DeleteExerciseDialog({
  name,
  isOpen,
  onOpenChange,
  onConfirmed,
}: DeleteExerciseDialogProps) {
  const translate = useTranslations("exercises");

  return (
    <ConfirmDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={translate("deleteExerciseTitle")}
      description={translate("deleteExerciseDescription", { name })}
      confirmLabel={translate("deleteExerciseConfirm")}
      onConfirmed={onConfirmed}
    />
  );
}
