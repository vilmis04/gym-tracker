import { useTranslations } from "use-intl";

import { LastAttemptLine } from "./last-attempt-line";
import { ParticipantSetLog } from "./participant-set-log";
import { ParticipantSwitcher } from "./participant-switcher";
import { useSetSummary } from "./use-set-summary";

import type { ExerciseLoggingProps } from "../logging.types";

/**
 * The open exercise card on phones (E08-T04): the participant chips
 * (several participants only; the signed-in user is chosen at first), the
 * chosen participant's result ("3 × 10 · 26 kg") and "Last time …"
 * (E08-T05), their sets and the Add set row. Switching participant shows their sets and steppers at once,
 * from what the page already has.
 */
export function ExerciseLogging({
  entry,
  participants,
  selectedParticipantId,
  onSelectParticipant,
  getSets,
  getLastAttempt,
  canEdit,
  setLog,
  noteLog,
}: ExerciseLoggingProps) {
  const translate = useTranslations("logging");
  const summarize = useSetSummary();
  const participant =
    participants.find(({ id }) => id === selectedParticipantId) ??
    participants.at(0);
  if (participant === undefined) return null;
  const sets = getSets(entry.id, participant.id);
  const lastAttempt = getLastAttempt(entry.exercise.id, participant.id);

  return (
    <div className="flex flex-col gap-5 pt-2">
      {participants.length > 1 && (
        <ParticipantSwitcher
          label={translate("loggingFor")}
          participants={participants}
          selectedId={participant.id}
          onSelect={onSelectParticipant}
        />
      )}
      <div className="flex flex-col">
        <p className="text-sm text-muted-foreground tabular-nums">
          {summarize(sets)}
        </p>
        {canEdit && (
          <LastAttemptLine key={participant.id} lastAttempt={lastAttempt} />
        )}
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
        layout="card"
      />
    </div>
  );
}
