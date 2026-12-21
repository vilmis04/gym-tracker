import { estimateOneRepMaxHundredths } from "./estimate-one-rep-max";
import { fromHundredths, toHundredths } from "./hundredths";

import type {
  MetricSet,
  PersonalBest,
  PersonalRecordKind,
} from "./metrics.types";

/**
 * Which of a session's sets are personal records (E08-T08), in their order:
 * a set is one when it beats the participant's best of their earlier
 * sessions *and* of the sets before it in this session, so the first
 * 62.5 kg is the record and the next 62.5 kg isn't. A weighted set beats the
 * heaviest weight, else the best estimated one-rep max; a set at 0 kg
 * (bodyweight) beats the most reps at 0 kg. A record nobody set before (the
 * first time at an exercise, the first set at 0 kg, the first set of 12 reps
 * or fewer) has nothing to beat: the first time is never a record.
 */
export const findPersonalRecords = (
  sets: readonly MetricSet[],
  previousBest: PersonalBest | null,
): (PersonalRecordKind | null)[] => {
  if (previousBest === null) return sets.map(() => null);
  let record = toRecord(previousBest);
  return sets.map((set) => {
    const kind = getRecordKind(set, record);
    record = raiseRecord(record, set);
    return kind;
  });
};

/**
 * The best of these sets (SQL's previous bests in actions.PersonalBest,
 * computed the same way); `null` without sets.
 */
export const findPersonalBest = (
  sets: readonly MetricSet[],
): PersonalBest | null => {
  const [first, ...rest] = sets;
  if (first === undefined) return null;
  const start: HundredthsRecord = {
    heaviest: toHundredths(first.weightKg),
    estimatedOneRepMax: null,
    bodyweightReps: null,
  };
  const best = [first, ...rest].reduce(
    (record, set) => raiseRecord(record, set, true),
    start,
  );
  return {
    heaviestWeightKg: fromHundredths(best.heaviest),
    bestEstimatedOneRepMaxKg:
      best.estimatedOneRepMax === null
        ? null
        : fromHundredths(best.estimatedOneRepMax),
    mostBodyweightReps: best.bodyweightReps,
  };
};

interface HundredthsRecord {
  heaviest: number;
  estimatedOneRepMax: number | null;
  bodyweightReps: number | null;
}

const toRecord = (best: PersonalBest): HundredthsRecord => ({
  heaviest: toHundredths(best.heaviestWeightKg),
  estimatedOneRepMax:
    best.bestEstimatedOneRepMaxKg === null
      ? null
      : toHundredths(best.bestEstimatedOneRepMaxKg),
  bodyweightReps: best.mostBodyweightReps,
});

const getRecordKind = (
  set: MetricSet,
  record: HundredthsRecord,
): PersonalRecordKind | null => {
  const weight = toHundredths(set.weightKg);
  if (weight === 0) {
    return record.bodyweightReps !== null && set.reps > record.bodyweightReps
      ? "reps"
      : null;
  }
  if (weight > record.heaviest) return "weight";
  const estimated = estimateOneRepMaxHundredths(set);
  return estimated !== null &&
    record.estimatedOneRepMax !== null &&
    estimated > record.estimatedOneRepMax
    ? "estimated_one_rep_max"
    : null;
};

// A record that was never set stays unset within a session (nothing from
// an earlier session to beat), unless the best of all sets is wanted.
const raiseRecord = (
  record: HundredthsRecord,
  set: MetricSet,
  shouldStartRecords = false,
): HundredthsRecord => {
  const weight = toHundredths(set.weightKg);
  const raise = (current: number | null, value: number | null) => {
    if (value === null) return current;
    if (current === null) return shouldStartRecords ? value : null;
    return Math.max(current, value);
  };
  return {
    heaviest: Math.max(record.heaviest, weight),
    estimatedOneRepMax:
      weight === 0
        ? record.estimatedOneRepMax
        : raise(record.estimatedOneRepMax, estimateOneRepMaxHundredths(set)),
    bodyweightReps:
      weight === 0
        ? raise(record.bodyweightReps, set.reps)
        : record.bodyweightReps,
  };
};
