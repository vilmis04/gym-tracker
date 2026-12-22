import { GripVertical } from "lucide-react";
import { useId } from "react";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";

import type { SessionExerciseDragHandleProps } from "../logging.types";

/**
 * The exercise card's drag handle (from 1024 px): pressing it lets the card
 * be dragged; focused, ↑ / ↓ move the card.
 */
export function SessionExerciseDragHandle({
  exerciseName,
  onPointerDown,
  onPointerUp,
  onKeyDown,
}: SessionExerciseDragHandleProps) {
  const translate = useTranslations("logging");
  const hintId = useId();

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="hidden cursor-grab text-muted-foreground active:cursor-grabbing lg:inline-flex"
        aria-label={translate("reorderExercise", { name: exerciseName })}
        aria-describedby={hintId}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onKeyDown={onKeyDown}
      >
        <GripVertical aria-hidden="true" size={20} strokeWidth={1.5} />
      </Button>
      <span id={hintId} className="sr-only">
        {translate("reorderHint")}
      </span>
    </>
  );
}
