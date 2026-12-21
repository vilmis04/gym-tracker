import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslations } from "use-intl";

import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { showToast } from "@/components/ui/toast";
import type { SessionMenuItem } from "@/features/sessions/sessions.types";

import { SessionExerciseCard } from "./session-exercise-card";
import { SessionExerciseDragHandle } from "./session-exercise-drag-handle";

import type { SessionExerciseItemProps } from "../logging.types";

/**
 * An exercise card with its editing (E08-T02): the ⋯ menu's **Move up** /
 * **Move down** (not at the ends) and **Remove**, the drag handle, and the
 * confirmation before removing an exercise with sets ("Remove exercise?":
 * its sets go for everyone). One holding a former participant's sets can't
 * be removed; Remove then says why. A read-only list shows the card alone.
 */
export function SessionExerciseItem({
  entry,
  index,
  count,
  isExpanded,
  onExpandedChange,
  canEdit,
  onMove,
  onRemove,
  cardRef,
  dragProps,
  handleProps,
  dropIndicator,
  isDragged,
}: SessionExerciseItemProps) {
  const translate = useTranslations("logging");
  const [isConfirmingRemove, setIsConfirmingRemove] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const name = entry.exercise.displayName;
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
  const moveItems: SessionMenuItem[] = [];
  if (index > 0) {
    moveItems.push({
      key: "moveUp",
      label: translate("moveUp"),
      icon: ArrowUp,
      onSelect: () => onMove("up"),
    });
  }
  if (index < count - 1) {
    moveItems.push({
      key: "moveDown",
      label: translate("moveDown"),
      icon: ArrowDown,
      onSelect: () => onMove("down"),
    });
  }
  const menuItems: readonly SessionMenuItem[] = canEdit
    ? [
        ...moveItems,
        {
          key: "remove",
          label: translate("removeExercise"),
          icon: Trash2,
          onSelect: requestRemove,
          isDestructive: true,
        },
      ]
    : [];

  return (
    <>
      <SessionExerciseCard
        entry={entry}
        isExpanded={isExpanded}
        onExpandedChange={onExpandedChange}
        menuItems={menuItems}
        menuTriggerRef={menuTriggerRef}
        dragHandle={
          canEdit &&
          handleProps !== undefined && (
            <SessionExerciseDragHandle exerciseName={name} {...handleProps} />
          )
        }
        dragProps={canEdit ? dragProps : undefined}
        dropIndicator={dropIndicator}
        isDragged={isDragged}
        cardRef={cardRef}
      >
        <p className="text-sm text-muted-foreground">
          {translate("setsComingSoon")}
        </p>
      </SessionExerciseCard>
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
