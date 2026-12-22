import { useState, type DragEvent, type KeyboardEvent } from "react";

import type {
  DropSide,
  ExerciseCardDragProps,
  ExerciseDragOptions,
  ExerciseDropTarget,
} from "../logging.types";

/**
 * Reordering the session's exercises by drag and drop from 1024 px
 * (E08-T02), with the browser's own drag and drop (mouse; phones use
 * **Move up / Move down** in the card's menu, which every width keeps as the
 * single-pointer and screen-reader way). A card only drags from its handle:
 * pressing the handle arms it. While dragging, the card under the pointer
 * shows a line on the half it would land on. The handle also moves its card
 * with ↑ / ↓.
 */
export function useExerciseDrag({ entryIds, onMove }: ExerciseDragOptions) {
  const [armedId, setArmedId] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<ExerciseDropTarget | null>(null);

  const endDrag = () => {
    setArmedId(null);
    setDraggedId(null);
    setDropTarget(null);
  };

  const getDragProps = (entryId: string): ExerciseCardDragProps => ({
    draggable: armedId === entryId,
    onDragStart: (event: DragEvent<HTMLElement>) => {
      if (armedId !== entryId) {
        event.preventDefault();
        return;
      }
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", entryId);
      setDraggedId(entryId);
    },
    onDragOver: (event: DragEvent<HTMLElement>) => {
      if (draggedId === null) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      const side = getDropSide(event);
      if (dropTarget?.entryId !== entryId || dropTarget.side !== side) {
        setDropTarget({ entryId, side });
      }
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      if (draggedId === null) return;
      event.preventDefault();
      const position = getDropPosition(
        entryIds,
        draggedId,
        entryId,
        getDropSide(event),
      );
      endDrag();
      onMove(draggedId, position);
    },
    onDragEnd: endDrag,
  });

  const getHandleProps = (entryId: string) => ({
    onPointerDown: () => setArmedId(entryId),
    // A press without a drag disarms it again.
    onPointerUp: () => setArmedId(null),
    onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
      const step = KEY_STEPS[event.key];
      if (step === undefined) return;
      event.preventDefault();
      onMove(entryId, entryIds.indexOf(entryId) + 1 + step);
    },
  });

  const getDropIndicator = (entryId: string): DropSide | null =>
    dropTarget?.entryId === entryId && dropTarget.entryId !== draggedId
      ? dropTarget.side
      : null;

  return { draggedId, getDragProps, getHandleProps, getDropIndicator };
}

/**
 * The 1-based position (MoveSessionExercise's) for dropping `draggedId` on
 * `side` of `targetId`.
 */
const getDropPosition = (
  entryIds: readonly string[],
  draggedId: string,
  targetId: string,
  side: DropSide,
) => {
  const targetIndex = entryIds.indexOf(targetId);
  const insertBeforeIndex = side === "before" ? targetIndex : targetIndex + 1;
  const draggedIndex = entryIds.indexOf(draggedId);
  // Taking the dragged card out shifts the later ones up by one.
  const indexWithoutDragged =
    insertBeforeIndex > draggedIndex
      ? insertBeforeIndex - 1
      : insertBeforeIndex;
  return indexWithoutDragged + 1;
};

const KEY_STEPS: Partial<Record<string, number>> = {
  ArrowUp: -1,
  ArrowDown: 1,
};

const getDropSide = (event: DragEvent<HTMLElement>): DropSide => {
  const { top, height } = event.currentTarget.getBoundingClientRect();
  return event.clientY < top + height / 2 ? "before" : "after";
};
