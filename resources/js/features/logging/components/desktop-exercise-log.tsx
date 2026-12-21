import { useId } from "react";

import { Avatar } from "@/components/ui/avatar";

import { LastAttemptLine } from "./last-attempt-line";
import { ParticipantSetLog } from "./participant-set-log";
import { SessionExerciseMenu } from "./session-exercise-menu";
import { useSetSummary } from "./use-set-summary";

import type { DesktopExerciseLogProps } from "../logging.types";

/**
 * The chosen exercise from 1024 px (E08-T04, the "Session · desktop"
 * mock-up): its name (20 px) with the ⋯ menu, then one column per
 * participant side by side (`bg-surface`, radius 18): avatar and name,
 * their result and "Last time …" (E08-T05), sets and Add set row, so
 * anyone's set is logged without switching.
 */
export function DesktopExerciseLog({
  entry,
  index,
  count,
  canEdit,
  onMove,
  onRemove,
  participants,
  getSets,
  getLastAttempt,
  setLog,
  noteLog,
  loggingItems,
}: DesktopExerciseLogProps) {
  const headingId = useId();
  const summarize = useSetSummary();

  return (
    <section
      aria-labelledby={headingId}
      className="flex min-w-0 flex-1 flex-col gap-6"
    >
      <div className="flex items-center gap-2">
        <h2 id={headingId} className="m-0 min-w-0 flex-1 text-xl font-semibold">
          {entry.exercise.displayName}
        </h2>
        <SessionExerciseMenu
          entry={entry}
          index={index}
          count={count}
          canEdit={canEdit}
          onMove={onMove}
          onRemove={onRemove}
          loggingItems={loggingItems}
        />
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-5">
        {participants.map((participant) => {
          const sets = getSets(entry.id, participant.id);
          const lastAttempt = getLastAttempt(entry.exercise.id, participant.id);
          return (
            <li
              key={participant.id}
              className="flex flex-col gap-4 rounded-xl bg-surface p-5"
            >
              <div className="flex items-center gap-2.5">
                <Avatar
                  name={participant.displayName}
                  imageUrl={participant.avatarUrl}
                  size="sm"
                  isDecorative
                />
                <h3 className="m-0 min-w-0 truncate text-base font-semibold">
                  {participant.displayName}
                </h3>
              </div>
              <div className="flex flex-col">
                <p className="text-sm text-muted-foreground tabular-nums">
                  {summarize(sets)}
                </p>
                {canEdit && <LastAttemptLine lastAttempt={lastAttempt} />}
              </div>
              <ParticipantSetLog
                entry={entry}
                participant={participant}
                participants={participants}
                sets={sets}
                lastAttempt={lastAttempt}
                canEdit={canEdit}
                setLog={setLog}
                noteLog={noteLog}
                layout="column"
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
