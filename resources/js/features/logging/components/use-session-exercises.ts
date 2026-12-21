import { router } from "@inertiajs/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "use-intl";

import { showToast } from "@/components/ui/toast";
import { useMediaQuery } from "@/components/ui/use-media-query";
import { getOutdatedSessionMessageKey } from "@/features/sessions/components/session-action-results";
import { errorMessageKey, type ErrorCode } from "@/lib/errors";

import { moveId } from "../move-id";
import { reloadedSessionExercisesSchema } from "../schemas";
import {
  addSessionExercise,
  moveSessionExercise,
  removeSessionExercise,
} from "../session-exercise-actions";

import type {
  AddExerciseHandler,
  MoveDirection,
  SessionExercisesOptions,
  SessionLogEntry,
} from "../logging.types";

/**
 * The session page's exercise list (E08-T02): which card is open (one at a
 * time), and adding, moving and removing exercises. A change reloads only
 * the page's `loggedExercises`, so everyone's latest list shows (live
 * updates come with E08-T07). A move shows the new order at once and goes
 * back to the server's if it fails.
 *
 * Opening a card scrolls it into view (`scrollBlock`). Adding opens the
 * new card and scrolls to it; an exercise already in the
 * session (picked again, or added by someone else meanwhile) opens its
 * card instead. A change the server refuses because the page is out of
 * date (the session was cancelled or locked, the card removed) says so and
 * reloads the whole page.
 */
export function useSessionExercises({
  sessionId,
  entries,
  listRef,
  scrollBlock,
}: SessionExercisesOptions) {
  const translate = useTranslations();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  // The order a move shows until the reload brings the server's.
  const [optimisticIds, setOptimisticIds] = useState<readonly string[] | null>(
    null,
  );
  const [announcement, setAnnouncement] = useState("");
  const cardElements = useRef(new Map<string, HTMLElement>());
  // The card to scroll to once it has rendered open.
  const scrollTargetIdRef = useRef<string | null>(null);
  const shouldReduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");

  const orderedEntries = useMemo(
    () => applyOrder(entries, optimisticIds),
    [entries, optimisticIds],
  );
  const exerciseIds = useMemo(
    () => entries.map(({ exercise }) => exercise.id),
    [entries],
  );

  useEffect(() => {
    const targetId = scrollTargetIdRef.current;
    if (targetId === null || targetId !== expandedId) return;
    const element = cardElements.current.get(targetId);
    if (element === undefined) return;
    scrollTargetIdRef.current = null;
    element.scrollIntoView({
      block: scrollBlock,
      behavior: shouldReduceMotion ? "auto" : "smooth",
    });
  });

  const setCardElement = (entryId: string) => (element: HTMLElement | null) => {
    if (element === null) cardElements.current.delete(entryId);
    else cardElements.current.set(entryId, element);
  };

  const openCard = (entryId: string) => {
    scrollTargetIdRef.current = entryId;
    setExpandedId(entryId);
  };

  const changeExpanded = (entryId: string, isExpanded: boolean) => {
    if (isExpanded) openCard(entryId);
    else setExpandedId(null);
  };

  const reloadList = ({
    openExerciseId,
    onFinish,
  }: { openExerciseId?: string; onFinish?: () => void } = {}) =>
    router.reload({
      only: ["loggedExercises"],
      onSuccess: (page) => {
        if (openExerciseId === undefined) return;
        const reloaded = reloadedSessionExercisesSchema.safeParse(
          page.props.loggedExercises,
        );
        const added = reloaded.success
          ? reloaded.data.find(({ exercise }) => exercise.id === openExerciseId)
          : undefined;
        if (added !== undefined) openCard(added.id);
      },
      onFinish,
    });

  const handleFailure = (error: ErrorCode, onFinish?: () => void) => {
    const outdatedMessageKey = getOutdatedSessionMessageKey(error);
    showToast(translate(outdatedMessageKey ?? errorMessageKey[error]));
    if (outdatedMessageKey === null) {
      onFinish?.();
      return;
    }
    router.reload({ onFinish });
  };

  const addExercise: AddExerciseHandler = async (exercise) => {
    const existing = entries.find((entry) => entry.exercise.id === exercise.id);
    if (existing !== undefined) {
      openCard(existing.id);
      return;
    }
    if (isAdding) return;
    setIsAdding(true);
    const result = await addSessionExercise({
      sessionId,
      exerciseId: exercise.id,
    });
    const finish = () => setIsAdding(false);
    if (!result.ok) {
      // Someone else may have added it meanwhile: its card opens after the
      // reload.
      if (result.error === "CONFLICT") {
        showToast(translate("sessions.sessionChanged"));
        reloadList({ openExerciseId: exercise.id, onFinish: finish });
        return;
      }
      handleFailure(result.error, finish);
      return;
    }
    reloadList({ openExerciseId: exercise.id, onFinish: finish });
  };

  const moveExercise = async (entryId: string, position: number) => {
    const currentIds = orderedEntries.map(({ id }) => id);
    const reorderedIds = moveId(currentIds, entryId, position);
    if (reorderedIds === currentIds) return;
    const name = orderedEntries.find(({ id }) => id === entryId)?.exercise
      .displayName;
    setOptimisticIds(reorderedIds);
    setAnnouncement(
      translate("logging.exerciseMoved", {
        name: name ?? "",
        position: reorderedIds.indexOf(entryId) + 1,
        count: reorderedIds.length,
      }),
    );
    const result = await moveSessionExercise({
      sessionExerciseId: entryId,
      position: reorderedIds.indexOf(entryId) + 1,
    });
    const showServerOrder = () => setOptimisticIds(null);
    if (!result.ok) {
      showServerOrder();
      handleFailure(result.error);
      return;
    }
    reloadList({ onFinish: showServerOrder });
  };

  const moveExerciseBy = (entryId: string, direction: MoveDirection) => {
    const index = orderedEntries.findIndex(({ id }) => id === entryId);
    void moveExercise(entryId, index + 1 + (direction === "up" ? -1 : 1));
  };

  const removeExercise = async ({ id, exercise }: SessionLogEntry) => {
    const result = await removeSessionExercise({ sessionExerciseId: id });
    if (!result.ok) {
      handleFailure(result.error);
      return;
    }
    showToast(
      translate("logging.exerciseRemoved", { name: exercise.displayName }),
    );
    if (expandedId === id) setExpandedId(null);
    reloadList({ onFinish: () => listRef.current?.focus() });
  };

  return {
    orderedEntries,
    exerciseIds,
    expandedId,
    changeExpanded,
    setCardElement,
    isAdding,
    addExercise,
    moveExercise: (entryId: string, position: number) =>
      void moveExercise(entryId, position),
    moveExerciseBy,
    removeExercise: (entry: SessionLogEntry) => void removeExercise(entry),
    announcement,
  };
}

// The entries in the optimistic order while it covers the same entries;
// once the list changed underneath (a reload), the server's order.
const applyOrder = (
  entries: readonly SessionLogEntry[],
  orderedIds: readonly string[] | null,
): readonly SessionLogEntry[] => {
  if (orderedIds === null || orderedIds.length !== entries.length) {
    return entries;
  }
  const entryById = new Map(entries.map((entry) => [entry.id, entry]));
  const ordered = orderedIds.flatMap((id) => entryById.get(id) ?? []);
  return ordered.length === entries.length ? ordered : entries;
};
