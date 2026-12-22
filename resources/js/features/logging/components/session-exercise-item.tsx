import { SessionExerciseCard } from "./session-exercise-card";
import { SessionExerciseMenu } from "./session-exercise-menu";

import type { SessionExerciseItemProps } from "../logging.types";

/**
 * An exercise card of the phone layout: the card with its ⋯ menu
 * (`SessionExerciseMenu`: machine, tags, Copy all, Move, Remove); the open card's body
 * is the logging (E08-T04).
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
  loggingItems,
  summary,
  children,
  cardRef,
}: SessionExerciseItemProps) {
  return (
    <SessionExerciseCard
      entry={entry}
      isExpanded={isExpanded}
      onExpandedChange={onExpandedChange}
      summary={summary}
      menu={
        <SessionExerciseMenu
          entry={entry}
          index={index}
          count={count}
          canEdit={canEdit}
          onMove={onMove}
          onRemove={onRemove}
          loggingItems={loggingItems}
        />
      }
      cardRef={cardRef}
    >
      {children}
    </SessionExerciseCard>
  );
}
