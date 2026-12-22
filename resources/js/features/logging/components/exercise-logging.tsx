import { ParticipantSetLog } from "./participant-set-log";
import { ParticipantSwitcher } from "./participant-switcher";
import { useSetSummary } from "./use-set-summary";

import type { ExerciseLoggingProps } from "../logging.types";

/**
 * The open exercise card on phones (E08-T04): the participant chips
 * (several participants only; the signed-in user is chosen at first), the
 * chosen participant's result ("3 × 10 · 26 kg"), their sets and the Add
 * set row. Switching participant shows their sets and steppers at once,
 * from what the page already has.
 */
export function ExerciseLogging({
  entry,
  participants,
  selectedParticipantId,
  onSelectParticipant,
  getSets,
  canEdit,
  setLog,
}: ExerciseLoggingProps) {
  const summarize = useSetSummary();
  const participant =
    participants.find(({ id }) => id === selectedParticipantId) ??
    participants.at(0);
  if (participant === undefined) return null;
  const sets = getSets(entry.id, participant.id);

  return (
    <div className="flex flex-col gap-5 pt-2">
      {participants.length > 1 && (
        <ParticipantSwitcher
          participants={participants}
          selectedId={participant.id}
          onSelect={onSelectParticipant}
        />
      )}
      <p className="text-sm text-muted-foreground tabular-nums">
        {summarize(sets)}
      </p>
      <ParticipantSetLog
        entry={entry}
        participant={participant}
        sets={sets}
        canEdit={canEdit}
        setLog={setLog}
        layout="card"
      />
    </div>
  );
}
