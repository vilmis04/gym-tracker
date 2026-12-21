import type { DisplayedSet, LastAttemptSet, SetDraft } from "./logging.types";

/**
 * What the Add set steppers start at for a participant's next set (D6,
 * E08-T05):
 *
 * - Set N → the last attempt's set N.
 * - Past the last attempt's sets, or without one → their previous set in
 *   this session.
 * - Neither → no weight and 10 reps (the epic's placeholder).
 */
export function getNextSetDefaults(
  sets: readonly DisplayedSet[],
  lastAttemptSets: readonly LastAttemptSet[],
): SetDraft {
  const nextSetNumber = sets.length + 1;
  const lastTime = lastAttemptSets.find(
    ({ setNumber }) => setNumber === nextSetNumber,
  );
  if (lastTime !== undefined) {
    return { weightKg: Number(lastTime.weightKg), reps: lastTime.reps };
  }
  const previous = sets.at(-1);
  if (previous === undefined) return { weightKg: null, reps: DEFAULT_REPS };
  return { weightKg: Number(previous.weightKg), reps: previous.reps };
}

/** A draft's weight as the set endpoints take it: "57.50". */
export function toWeightKg(weightKg: number): string {
  return weightKg.toFixed(2);
}

const DEFAULT_REPS = 10;
