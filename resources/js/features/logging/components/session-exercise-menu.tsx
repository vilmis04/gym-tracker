import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslations } from "use-intl";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { showToast } from "@/components/ui/toast";
import { SessionActionsMenu } from "@/features/sessions/components/session-actions-menu";
import type { SessionMenuItem } from "@/features/sessions/sessions.types";

import type { SessionExerciseMenuProps } from "../logging.types";

/**
 * An exercise's ⋯ menu (E08-T02, E08-T04): the machine and tags as muted
 * lines (kept off the main view), then the logging items (**Copy all**,
 * E08-T05), **Move up** / **Move down** (not at
 * the ends) and **Remove**, with the confirmation before removing an
 * exercise with sets ("Remove exercise?": its sets go for everyone). One
 * holding a former participant's sets can't be removed; Remove then says
 * why. A read-only list's menu has only the details (none: no menu).
 */
export function SessionExerciseMenu({
  entry,
  index,
  count,
  canEdit,
  onMove,
  onRemove,
  loggingItems = NO_ITEMS,
}: SessionExerciseMenuProps) {
  const translate = useTranslations("logging");
  const [isConfirmingRemove, setIsConfirmingRemove] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const { exercise } = entry;
  const name = exercise.displayName;
  const setCount = entry.sets.length;

  const requestRemove = () => {
    if (entry.hasFormerParticipantData) {
      showToast(translate("removeExerciseBlocked", { name }));
      return;
    }
    if (setCount === 0) {
      onRemove();
      return;
    }
    setIsConfirmingRemove(true);
  };
  const items: SessionMenuItem[] = canEdit ? [...loggingItems] : [];
  if (canEdit && index > 0) {
    items.push({
      key: "moveUp",
      label: translate("moveUp"),
      icon: ArrowUp,
      onSelect: () => onMove("up"),
    });
  }
  if (canEdit && index < count - 1) {
    items.push({
      key: "moveDown",
      label: translate("moveDown"),
      icon: ArrowDown,
      onSelect: () => onMove("down"),
    });
  }
  if (canEdit) {
    items.push({
      key: "remove",
      label: translate("removeExercise"),
      icon: Trash2,
      onSelect: requestRemove,
      isDestructive: true,
    });
  }
  const details: string[] = [];
  if (exercise.machineName !== null) {
    details.push(translate("machineDetail", { name: exercise.machineName }));
  }
  if (exercise.tags.length > 0) {
    details.push(
      translate("tagsDetail", {
        tags: exercise.tags.map(({ label }) => label).join(", "),
      }),
    );
  }

  return (
    <>
      <SessionActionsMenu
        items={items}
        details={details}
        triggerRef={menuTriggerRef}
        label={translate("exerciseActions", { name })}
      />
      <ConfirmDialog
        isOpen={isConfirmingRemove}
        onOpenChange={setIsConfirmingRemove}
        title={translate("removeExerciseTitle")}
        description={translate("removeExerciseDescription", {
          name,
          count: setCount,
        })}
        confirmLabel={translate("remove")}
        onConfirmed={onRemove}
        returnFocusRef={menuTriggerRef}
      />
    </>
  );
}

const NO_ITEMS: readonly SessionMenuItem[] = [];
