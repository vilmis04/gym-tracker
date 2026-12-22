import { useMemo, useRef } from "react";
import { useTranslations } from "use-intl";

import { useDeletedUser } from "@/lib/profiles/use-deleted-user";
import { focusNeighborItem } from "@/lib/utils/focus-neighbor-item";

import { getNextSetDefaults } from "../next-set-defaults";
import { AddSetForm } from "./add-set-form";
import { ParticipantNote } from "./participant-note";
import { SetRow } from "./set-row";

import type { LastAttemptSet, ParticipantSetLogProps } from "../logging.types";

/**
 * One participant's sets of an exercise and, for editors, the **Add set**
 * row under them (E08-T04): the card's selected participant on phones, a
 * column on desktop. A set someone else typed for them shows that
 * person's avatar (E08-T07), "Deleted user" once their account is gone
 * (E10-T05). Their note (E08-T06) sits between the two. The Add set row starts at `getNextSetDefaults`: the
 * last attempt's set N, else this session's previous set (E08-T05).
 *
 * Focus stays here when what had it goes away (E10-T02): a deleted set's
 * goes to the next set, a closed note field's to the note, else to **Add
 * set** (not its fields, which would open a phone's keyboard).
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
  const deletedUser = useDeletedUser();
  const containerRef = useRef<HTMLDivElement>(null);
  const setListRef = useRef<HTMLOListElement>(null);
  const participantsById = useMemo(
    () => new Map(participants.map((person) => [person.id, person])),
    [participants],
  );
  const lastAttemptSets =
    lastAttempt.status === "ready" && lastAttempt.lastAttempt !== null
      ? lastAttempt.lastAttempt.sets
      : NO_SETS;

  const getRecorder = (recordedBy: string | null) => {
    if (recordedBy === participant.id) return null;
    if (recordedBy === null) return deletedUser;
    return participantsById.get(recordedBy) ?? null;
  };
  const getAddSetButton = () =>
    containerRef.current?.querySelector<HTMLElement>(
      ":scope > form [type=submit]",
    );
  const moveFocusFromSet = (index: number) =>
    focusNeighborItem({
      list: setListRef.current,
      index,
      fallback: getAddSetButton(),
    });

  return (
    <div ref={containerRef} className="flex flex-col gap-5">
      {sets.length > 0 && (
        <ol
          ref={setListRef}
          aria-label={translate("setsOf", { name: participant.displayName })}
          className="flex flex-col"
        >
          {sets.map((set, index) => (
            <SetRow
              key={set.id}
              set={set}
              recorder={getRecorder(set.recordedBy)}
              canEdit={canEdit}
              layout={layout}
              onUpdate={(values) => setLog.updateSet(set.id, values)}
              onDelete={() => {
                moveFocusFromSet(index);
                setLog.deleteSet(set.id);
              }}
              onRetry={() => setLog.retrySet(set.id)}
              onDiscard={() => {
                moveFocusFromSet(index);
                setLog.discardSet(set.id);
              }}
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
        onClosedWithoutNote={() => getAddSetButton()?.focus()}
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
