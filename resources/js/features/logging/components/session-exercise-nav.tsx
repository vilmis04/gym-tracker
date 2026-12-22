import { useTranslations } from "use-intl";

import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { cn } from "@/lib/utils/cn";

import { SessionExerciseDragHandle } from "./session-exercise-drag-handle";

import type { SessionExerciseNavProps } from "../logging.types";

/**
 * The session's exercises from 1024 px (E08-T04, the "Session · desktop"
 * mock-up's left column): one 44 px row per exercise with the signed-in
 * user's result, the chosen one on `bg-primary-soft` (`aria-current`),
 * then **Add exercise**. Editors reorder by dragging a row's handle (or ↑ /
 * ↓ on it, E08-T02); the dragged row is dimmed and a line shows where it
 * would land.
 */
export function SessionExerciseNav({
  entries,
  selectedId,
  onSelect,
  getSummary,
  canEdit,
  getDragProps,
  getHandleProps,
  getDropIndicator,
  draggedId,
  setItemElement,
  addExercise,
}: SessionExerciseNavProps) {
  const translate = useTranslations("logging");

  return (
    <nav
      aria-label={translate("exerciseList")}
      className="flex w-60 shrink-0 flex-col gap-1"
    >
      <ul className="flex flex-col gap-1">
        {entries.map((entry) => {
          const isSelected = entry.id === selectedId;
          const dropIndicator = getDropIndicator(entry.id);
          return (
            <li
              key={entry.id}
              ref={setItemElement(entry.id)}
              data-drop-indicator={dropIndicator ?? undefined}
              className={cn(
                "relative flex items-center",
                draggedId === entry.id && "opacity-50",
                "data-[drop-indicator=after]:after:absolute data-[drop-indicator=after]:after:inset-x-0 data-[drop-indicator=after]:after:-bottom-0.5 data-[drop-indicator=after]:after:h-0.5 data-[drop-indicator=after]:after:bg-primary",
                "data-[drop-indicator=before]:before:absolute data-[drop-indicator=before]:before:inset-x-0 data-[drop-indicator=before]:before:-top-0.5 data-[drop-indicator=before]:before:h-0.5 data-[drop-indicator=before]:before:bg-primary",
              )}
              {...(canEdit ? getDragProps(entry.id) : {})}
            >
              {canEdit && (
                <SessionExerciseDragHandle
                  exerciseName={entry.exercise.displayName}
                  {...getHandleProps(entry.id)}
                />
              )}
              <button
                type="button"
                aria-current={isSelected || undefined}
                onClick={() => onSelect(entry.id)}
                className={cn(
                  "flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-sm px-3 text-left text-sm",
                  isSelected
                    ? "bg-primary-soft font-semibold"
                    : "font-normal hover:bg-surface",
                  FOCUS_RING_CLASS_NAME,
                )}
              >
                <span className="min-w-0 flex-1 truncate">
                  {entry.exercise.displayName}
                </span>{" "}
                <span className="shrink-0 font-normal text-muted-foreground tabular-nums">
                  {getSummary(entry) ?? (
                    <>
                      <span aria-hidden="true">—</span>
                      <span className="sr-only">{translate("notStarted")}</span>
                    </>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {addExercise}
    </nav>
  );
}
