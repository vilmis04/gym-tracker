import { Dumbbell, Plus } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useTranslations } from "use-intl";

import { useCurrentUser } from "@/components/common/auth/account-context";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useMediaQuery } from "@/components/ui/use-media-query";
import type { BuddyUser } from "@/features/buddies/buddies.types";
import { AddExercise } from "@/features/exercises/components/add-exercise";
import { cn } from "@/lib/utils/cn";

import { formatSetCount } from "../format-sets";
import { DesktopExerciseLog } from "./desktop-exercise-log";
import { ExerciseLogging } from "./exercise-logging";
import { SessionExerciseItem } from "./session-exercise-item";
import { SessionExerciseNav } from "./session-exercise-nav";
import { useCopyLastAttemptItems } from "./use-copy-last-attempt-items";
import { useExerciseDrag } from "./use-exercise-drag";
import { useLastAttempts } from "./use-last-attempts";
import { useNoteItems } from "./use-note-items";
import { useNoteLog } from "./use-note-log";
import { useSessionExercises } from "./use-session-exercises";
import { useSetLog } from "./use-set-log";
import { useSetSummary } from "./use-set-summary";

import type {
  SessionExerciseListProps,
  SessionLogEntry,
} from "../logging.types";

/**
 * The session page's exercises and their logging (E08-T02, E08-T04).
 *
 * - **Phones** (the Session mock-up): one card per exercise in the
 *   session's order, one open at a time and scrolled so its Add set row
 *   sits just above the **Add exercise** bar (fixed above the bottom
 *   navigation, in the thumb's reach). A collapsed card shows the signed-in
 *   user's own result; the open one logs for the participant chosen with
 *   its chips (the signed-in user at first; the choice stays across cards).
 * - **From 1024 px** ("Session · desktop"): the exercises on the left
 *   (drag to reorder, **Add exercise** under them) and the chosen one's
 *   participants side by side, each with their own Add set row.
 *
 * Each participant's last attempt is prefetched for every exercise
 * (`useLastAttempts`): the open card shows "Last time …", pre-fills the Add
 * set row from it and offers **Copy all** in the ⋯ menu (E08-T05). The
 * menu's **Add note** opens a participant's note field (`useNoteLog`,
 * E08-T06).
 *
 * Sets change optimistically (`useSetLog`). **Add exercise** opens
 * AddExercise: picking an exercise adds it last, opened; one already in the
 * session opens its card. Members reorder and remove from the exercise's ⋯
 * menu, which also holds its machine and tags. A read-only list (cancelled
 * or locked session) shows what was logged, with no controls.
 */
export function SessionExerciseList({
  sessionId,
  entries,
  participants,
  canEdit,
  onUnsavedChange,
}: SessionExerciseListProps) {
  const translate = useTranslations("logging");
  const listRef = useRef<HTMLElement>(null);
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const currentUserId = useCurrentUser()?.id ?? "";
  const [selectedParticipantId, setSelectedParticipantId] =
    useState(currentUserId);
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
  } = useSessionExercises({
    sessionId,
    entries,
    listRef,
    // Phones: the open card's bottom (Add set) right above the bar.
    scrollBlock: isDesktop ? "nearest" : "end",
  });
  const entryIds = orderedEntries.map(({ id }) => id);
  const { draggedId, getDragProps, getHandleProps, getDropIndicator } =
    useExerciseDrag({ entryIds, onMove: moveExercise });
  const setLog = useSetLog({ entries });
  const noteLog = useNoteLog({ entries });
  const hasUnsavedChanges = setLog.hasUnsavedSets || noteLog.hasFailedNotes;
  const reportUnsavedChange = useEffectEvent(onUnsavedChange);
  useEffect(() => {
    reportUnsavedChange(hasUnsavedChanges);
  }, [hasUnsavedChanges]);
  const getLastAttempt = useLastAttempts({
    sessionId,
    entries,
    participants,
    isEnabled: canEdit,
  });
  const getCopyItems = useCopyLastAttemptItems({
    participants,
    getSets: setLog.getSets,
    getLastAttempt,
    setLog,
  });
  const getNoteItems = useNoteItems({
    participants,
    noteLog,
    onOpen: (entry) => changeExpanded(entry.id, true),
  });
  const getLoggingItems = (
    entry: SessionLogEntry,
    targets: readonly BuddyUser[],
  ) => [...getCopyItems(entry, targets), ...getNoteItems(entry, targets)];
  const selectedParticipant =
    participants.find(({ id }) => id === selectedParticipantId) ??
    participants.at(0);
  const summarize = useSetSummary();
  const count = orderedEntries.length;
  const selectedIndex = Math.max(
    0,
    orderedEntries.findIndex(({ id }) => id === expandedId),
  );
  const selectedEntry = orderedEntries.at(selectedIndex);

  const addExerciseControl = canEdit && (
    <AddExercise
      isInSession
      excludeIds={exerciseIds}
      onSelect={addExercise}
      trigger={
        <Button
          variant={isDesktop ? "ghost" : "secondary"}
          className={cn(
            "w-full",
            isDesktop && "justify-start px-3 font-normal text-muted-foreground",
          )}
          isLoading={isAdding}
          loadingLabel={translate("addingExercise")}
        >
          <Plus
            aria-hidden="true"
            size={isDesktop ? 16 : 20}
            strokeWidth={1.75}
          />
          {translate("addExercise")}
        </Button>
      }
    />
  );

  const renderContent = () => {
    if (count === 0) {
      return (
        <>
          <EmptyState
            icon={<Dumbbell aria-hidden="true" size={20} strokeWidth={1.5} />}
            message={translate(canEdit ? "emptyList" : "emptyListReadOnly")}
          />
          {isDesktop && addExerciseControl}
        </>
      );
    }
    if (isDesktop && selectedEntry !== undefined) {
      return (
        <div className="flex items-start gap-10">
          <SessionExerciseNav
            entries={orderedEntries}
            selectedId={selectedEntry.id}
            onSelect={(entryId) => changeExpanded(entryId, true)}
            getSummary={(entry) =>
              formatSetCount(setLog.getSets(entry.id, currentUserId))
            }
            canEdit={canEdit}
            getDragProps={getDragProps}
            getHandleProps={getHandleProps}
            getDropIndicator={getDropIndicator}
            draggedId={draggedId}
            setItemElement={setCardElement}
            addExercise={addExerciseControl}
          />
          <DesktopExerciseLog
            entry={selectedEntry}
            index={selectedIndex}
            count={count}
            canEdit={canEdit}
            onMove={(direction) => moveExerciseBy(selectedEntry.id, direction)}
            onRemove={() => removeExercise(selectedEntry)}
            loggingItems={getLoggingItems(selectedEntry, participants)}
            participants={participants}
            getSets={setLog.getSets}
            getLastAttempt={getLastAttempt}
            setLog={setLog}
            noteLog={noteLog}
          />
        </div>
      );
    }
    return (
      <ul className="flex flex-col">
        {orderedEntries.map((entry, index) => (
          <SessionExerciseItem
            key={entry.id}
            entry={entry}
            index={index}
            count={count}
            isExpanded={expandedId === entry.id}
            onExpandedChange={(isExpanded) =>
              changeExpanded(entry.id, isExpanded)
            }
            canEdit={canEdit}
            onMove={(direction) => moveExerciseBy(entry.id, direction)}
            onRemove={() => removeExercise(entry)}
            loggingItems={
              selectedParticipant === undefined
                ? []
                : getLoggingItems(entry, [selectedParticipant])
            }
            summary={summarize(setLog.getSets(entry.id, currentUserId))}
            cardRef={setCardElement(entry.id)}
          >
            <ExerciseLogging
              entry={entry}
              participants={participants}
              selectedParticipantId={selectedParticipantId}
              onSelectParticipant={setSelectedParticipantId}
              getSets={setLog.getSets}
              getLastAttempt={getLastAttempt}
              canEdit={canEdit}
              setLog={setLog}
              noteLog={noteLog}
            />
          </SessionExerciseItem>
        ))}
      </ul>
    );
  };

  return (
    <section
      ref={listRef}
      tabIndex={-1}
      aria-label={translate("exerciseList")}
      className={cn(
        "flex flex-col outline-none",
        isDesktop ? "max-w-none" : "max-w-2xl",
        // Room for the fixed Add exercise bar below the last card.
        canEdit && !isDesktop && "pb-20",
      )}
    >
      {renderContent()}
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {canEdit && !isDesktop && (
        <div
          data-bottom-bar=""
          className="fixed inset-x-0 bottom-(--bottom-nav-inset) z-30 border-t border-border bg-background pt-3 pr-[max(1.25rem,env(safe-area-inset-right,0px))] pb-4.5 pl-[max(1.25rem,env(safe-area-inset-left,0px))]"
        >
          {addExerciseControl}
        </div>
      )}
    </section>
  );
}
