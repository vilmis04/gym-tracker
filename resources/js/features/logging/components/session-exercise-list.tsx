import { Dumbbell, Plus } from "lucide-react";
import { useRef } from "react";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { AddExercise } from "@/features/exercises/components/add-exercise";
import { cn } from "@/lib/utils/cn";

import { SessionExerciseItem } from "./session-exercise-item";
import { useExerciseDrag } from "./use-exercise-drag";
import { useSessionExercises } from "./use-session-exercises";

import type { SessionExerciseListProps } from "../logging.types";

/**
 * The session page's exercises (E08-T02, the Session mock-up): one card per
 * exercise in the session's order, one open at a time, and the **Add
 * exercise** bar fixed at the bottom on phones (above the bottom
 * navigation; from 1024 px it follows the list, where E08-T04's desktop
 * layout moves it into the exercise column). It opens AddExercise (the picker with "Recently used" and
 * **Create “…”**): picking an exercise adds it as the last card, opened and
 * scrolled to; one already in the session opens its card instead. Members
 * reorder with the card menu's **Move up / Move down** or, from 1024 px,
 * the drag handle, and remove from the menu. A read-only list (cancelled
 * or locked session) has none of these.
 */
export function SessionExerciseList({
  sessionId,
  entries,
  canEdit,
}: SessionExerciseListProps) {
  const translate = useTranslations("logging");
  const listRef = useRef<HTMLElement>(null);
  const {
    orderedEntries,
    exerciseIds,
    expandedId,
    changeExpanded,
    setCardElement,
    isAdding,
    addExercise,
    moveExercise,
    moveExerciseBy,
    removeExercise,
    announcement,
  } = useSessionExercises({ sessionId, entries, listRef });
  const entryIds = orderedEntries.map(({ id }) => id);
  const { draggedId, getDragProps, getHandleProps, getDropIndicator } =
    useExerciseDrag({ entryIds, onMove: moveExercise });

  return (
    <section
      ref={listRef}
      tabIndex={-1}
      aria-label={translate("exerciseList")}
      className={cn(
        "flex max-w-2xl flex-col outline-none",
        // Room for the fixed Add exercise bar below the last card.
        canEdit && "pb-20 lg:pb-0",
      )}
    >
      {orderedEntries.length === 0 ? (
        <EmptyState
          icon={<Dumbbell aria-hidden="true" size={20} strokeWidth={1.5} />}
          message={translate(canEdit ? "emptyList" : "emptyListReadOnly")}
        />
      ) : (
        <ul className="flex flex-col">
          {orderedEntries.map((entry, index) => (
            <SessionExerciseItem
              key={entry.id}
              entry={entry}
              index={index}
              count={orderedEntries.length}
              isExpanded={expandedId === entry.id}
              onExpandedChange={(isExpanded) =>
                changeExpanded(entry.id, isExpanded)
              }
              canEdit={canEdit}
              onMove={(direction) => moveExerciseBy(entry.id, direction)}
              onRemove={() => removeExercise(entry)}
              cardRef={setCardElement(entry.id)}
              dragProps={getDragProps(entry.id)}
              handleProps={getHandleProps(entry.id)}
              dropIndicator={getDropIndicator(entry.id)}
              isDragged={draggedId === entry.id}
            />
          ))}
        </ul>
      )}
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {canEdit && (
        <div className="fixed inset-x-0 bottom-(--bottom-nav-inset) z-30 border-t border-border bg-background pt-3 pr-[max(1.25rem,env(safe-area-inset-right,0px))] pb-4.5 pl-[max(1.25rem,env(safe-area-inset-left,0px))] lg:static lg:mt-4 lg:border-t-0 lg:p-0">
          <AddExercise
            isInSession
            excludeIds={exerciseIds}
            onSelect={addExercise}
            trigger={
              <Button
                variant="secondary"
                className="w-full lg:w-auto"
                isLoading={isAdding}
                loadingLabel={translate("addingExercise")}
              >
                <Plus aria-hidden="true" size={20} strokeWidth={1.75} />
                {translate("addExercise")}
              </Button>
            }
          />
        </div>
      )}
    </section>
  );
}
