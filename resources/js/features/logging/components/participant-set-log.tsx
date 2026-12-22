import { useMemo } from "react";
import { useTranslations } from "use-intl";

import { getNextSetDefaults } from "../next-set-defaults";
import { AddSetForm } from "./add-set-form";
import { ParticipantNote } from "./participant-note";
import { SetRow } from "./set-row";

import type { LastAttemptSet, ParticipantSetLogProps } from "../logging.types";

/**
 * One participant's sets of an exercise and, for editors, the **Add set**
 * row under them (E08-T04): the card's selected participant on phones, a
 * column on desktop. A set someone else typed for them shows that
 * person's avatar (E08-T07). Their note (E08-T06) sits between the two. The Add set row starts at `getNextSetDefaults`: the
 * last attempt's set N, else this session's previous set (E08-T05).
 */
export function ParticipantSetLog({
  entry,
  participant,
  participants,
  sets,
  lastAttempt,
  canEdit,
  setLog,
  noteLog,
  layout,
}: ParticipantSetLogProps) {
  const translate = useTranslations("logging");
  const participantsById = useMemo(
    () => new Map(participants.map((person) => [person.id, person])),
    [participants],
  );
  const lastAttemptSets =
    lastAttempt.status === "ready" && lastAttempt.lastAttempt !== null
      ? lastAttempt.lastAttempt.sets
      : NO_SETS;

  return (
    <div className="flex flex-col gap-5">
      {sets.length > 0 && (
        <ol
          aria-label={translate("setsOf", { name: participant.displayName })}
          className="flex flex-col"
        >
          {sets.map((set) => (
            <SetRow
              key={set.id}
              set={set}
              recorder={
                set.recordedBy === participant.id || set.recordedBy === null
                  ? null
                  : (participantsById.get(set.recordedBy) ?? null)
              }
              canEdit={canEdit}
              layout={layout}
              onUpdate={(values) => setLog.updateSet(set.id, values)}
              onDelete={() => setLog.deleteSet(set.id)}
              onRetry={() => setLog.retrySet(set.id)}
              onDiscard={() => setLog.discardSet(set.id)}
            />
          ))}
        </ol>
      )}
      <ParticipantNote
        entryId={entry.id}
        participant={participant}
        canEdit={canEdit}
        noteLog={noteLog}
        layout={layout}
      />
      {canEdit && (
        <AddSetForm
          key={`${entry.id}:${participant.id}`}
          defaults={getNextSetDefaults(sets, lastAttemptSets)}
          nextSetNumber={sets.length + 1}
          participantName={participant.displayName}
          onAdd={(values) => setLog.logSet(entry.id, participant.id, values)}
          layout={layout}
        />
      )}
    </div>
  );
}

const NO_SETS: readonly LastAttemptSet[] = [];
