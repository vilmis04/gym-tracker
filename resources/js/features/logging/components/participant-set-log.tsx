import { useTranslations } from "use-intl";

import { getNextSetDefaults } from "../next-set-defaults";
import { AddSetForm } from "./add-set-form";
import { SetRow } from "./set-row";

import type { LastAttemptSet, ParticipantSetLogProps } from "../logging.types";

/**
 * One participant's sets of an exercise and, for editors, the **Add set**
 * row under them (E08-T04): the card's selected participant on phones, a
 * column on desktop. The Add set row starts at `getNextSetDefaults`: the
 * last attempt's set N, else this session's previous set (E08-T05).
 */
export function ParticipantSetLog({
  entry,
  participant,
  sets,
  lastAttempt,
  canEdit,
  setLog,
  layout,
}: ParticipantSetLogProps) {
  const translate = useTranslations("logging");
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
