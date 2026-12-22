import { fromHundredths, toHundredths } from "./hundredths";
import { findPersonalBest } from "./personal-records";

import type {
  MetricSet,
  PersonalBest,
  PersonalRecordKind,
  SessionMetrics,
} from "./metrics.types";

/**
 * The metrics of a session's sets of one exercise (E09-T01), as SQL's
 * `session_metrics` (actions/session_metrics.go) computes them; `null`
 * without sets.
 */
export const summarizeSets = (
  sets: readonly MetricSet[],
): SessionMetrics | null => {
  const [first, ...rest] = sets;
  const best = findPersonalBest(sets);
  if (first === undefined || best === null) return null;
  const topSet = rest.reduce(pickTopSet, first);
  const topSetHundredths = toHundredths(topSet.weightKg);
  const volumeHundredths = sets.reduce(
    (volume, { weightKg, reps }) => volume + toHundredths(weightKg) * reps,
    0,
  );
  return {
    setCount: sets.length,
    totalReps: sets.reduce((total, { reps }) => total + reps, 0),
    maxReps: Math.max(...sets.map(({ reps }) => reps)),
    volumeKg: fromHundredths(volumeHundredths),
    topSet: { weightKg: fromHundredths(topSetHundredths), reps: topSet.reps },
    bestEstimatedOneRepMaxKg: best.bestEstimatedOneRepMaxKg,
    isBodyweight: topSetHundredths === 0,
  };
};

/**
 * Which bests of someone's earlier sessions a session beats. It beats one
 * exactly when findPersonalRecords marks one of its sets, so a session is a
 * record wherever one of its sets shows the PR chip (E08-T08).
 */
export const findSessionRecords = (
  sets: readonly MetricSet[],
  previousBest: PersonalBest | null,
): PersonalRecordKind[] => {
  const best = findPersonalBest(sets);
  if (best === null || previousBest === null) return [];
  const beaten: Record<PersonalRecordKind, boolean> = {
    weight:
      toHundredths(best.heaviestWeightKg) >
      toHundredths(previousBest.heaviestWeightKg),
    estimated_one_rep_max:
      best.bestEstimatedOneRepMaxKg !== null &&
      previousBest.bestEstimatedOneRepMaxKg !== null &&
      toHundredths(best.bestEstimatedOneRepMaxKg) >
        toHundredths(previousBest.bestEstimatedOneRepMaxKg),
    reps:
      best.mostBodyweightReps !== null &&
      previousBest.mostBodyweightReps !== null &&
      best.mostBodyweightReps > previousBest.mostBodyweightReps,
  };
  return RECORD_KINDS.filter((kind) => beaten[kind]);
};

const RECORD_KINDS: readonly PersonalRecordKind[] = [
  "weight",
  "estimated_one_rep_max",
  "reps",
];

const pickTopSet = (top: MetricSet, set: MetricSet): MetricSet => {
  const difference = toHundredths(set.weightKg) - toHundredths(top.weightKg);
  if (difference !== 0) return difference > 0 ? set : top;
  return set.reps > top.reps ? set : top;
};
