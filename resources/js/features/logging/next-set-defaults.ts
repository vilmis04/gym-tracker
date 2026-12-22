import type { DisplayedSet, SetDraft } from "./logging.types";

/**
 * What the Add set steppers start at for a participant's next set: their
 * previous set in this session, else no weight and 10 reps (the epic's
 * placeholder). E08-T05 puts the last attempt's set N first.
 */
export function getNextSetDefaults(sets: readonly DisplayedSet[]): SetDraft {
  const previous = sets.at(-1);
  if (previous === undefined) return { weightKg: null, reps: DEFAULT_REPS };
  return { weightKg: Number(previous.weightKg), reps: previous.reps };
}

/** A draft's weight as the set endpoints take it: "57.50". */
export function toWeightKg(weightKg: number): string {
  return weightKg.toFixed(2);
}

const DEFAULT_REPS = 10;
