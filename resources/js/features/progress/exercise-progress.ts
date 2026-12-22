import type { PersonalRecordKind } from "@/lib/metrics/metrics.types";

import { filterByRange } from "./filter-by-range";

import type {
  BuildExerciseProgressInput,
  ExerciseAttempt,
  ExerciseProgress,
  ProgressMetric,
  ProgressPoint,
  ValueChange,
} from "./progress.types";

/**
 * The metrics an exercise is shown by, the default first. One only ever done
 * with bodyweight has just its reps; a single weighted set in the whole
 * history (not just the range, so the buttons don't come and go) makes it a
 * weighted exercise.
 */
export function getProgressMetrics(
  attempts: readonly ExerciseAttempt[],
): readonly [ProgressMetric, ...ProgressMetric[]] {
  const isBodyweightExercise =
    attempts.length > 0 && attempts.every(({ isBodyweight }) => isBodyweight);
  return isBodyweightExercise ? BODYWEIGHT_METRICS : WEIGHTED_METRICS;
}

/**
 * Everything the page says about a metric over a range, from one filtered
 * list, so the headline, the chart and the history can't disagree.
 *
 * - `points`: the range's sessions that have the metric. An estimated 1RM
 *   needs a weighted set of 12 reps or fewer; everything else every session
 *   has (a bodyweight session of a weighted exercise is at 0 kg).
 * - `best`: the highest of the points.
 * - `change`: from the first of the points to the last, so negative after a
 *   lighter session even next to a high best; `null` with fewer than two
 *   points. Its `ratio` (0.14 = +14%) is `null` when it starts from 0.
 * - Records are the server's: they beat every earlier session, also those
 *   before the range.
 */
export function buildExerciseProgress({
  attempts,
  metric,
  range,
  now,
  timeZone,
}: BuildExerciseProgressInput): ExerciseProgress {
  const attemptsInRange = filterByRange({ attempts, range, now, timeZone });
  const points = attemptsInRange.flatMap((attempt): ProgressPoint[] => {
    const value = getMetricValue(attempt, metric);
    return value === null
      ? []
      : [
          {
            attempt,
            time: new Date(attempt.sessionDate).getTime(),
            value,
            isRecord: isMetricRecord(attempt, metric),
          },
        ];
  });

  return {
    attempts: attemptsInRange,
    points,
    best:
      points.length === 0
        ? null
        : Math.max(...points.map(({ value }) => value)),
    change: getChange(points),
  };
}

/** The attempt's value of the metric; `null` when it has none. */
export function getMetricValue(
  attempt: ExerciseAttempt,
  metric: ProgressMetric,
): number | null {
  switch (metric) {
    case "top_weight":
      return Number(attempt.topSet.weightKg);
    case "estimated_one_rep_max":
      return attempt.bestEstimatedOneRepMaxKg === null
        ? null
        : Number(attempt.bestEstimatedOneRepMaxKg);
    case "volume":
      return Number(attempt.volumeKg);
    case "total_reps":
      return attempt.totalReps;
    case "max_reps":
      return attempt.maxReps;
  }
}

/**
 * Whether the attempt is a personal record in this metric. Volume and total
 * reps have none: a PR is always about one set (E08-T08), and the PR chip
 * means the same here as on the session's page.
 */
export function isMetricRecord(
  { records }: ExerciseAttempt,
  metric: ProgressMetric,
): boolean {
  const recordKind = METRIC_RECORD_KINDS[metric];
  return recordKind !== null && records.includes(recordKind);
}

/** How far `to` is from `from`; no `ratio` when that is 0. */
export function compareValues(from: number, to: number): ValueChange {
  const difference = to - from;
  return { difference, ratio: from === 0 ? null : difference / from };
}

const WEIGHTED_METRICS = [
  "top_weight",
  "estimated_one_rep_max",
  "volume",
  "total_reps",
] as const satisfies readonly ProgressMetric[];

const BODYWEIGHT_METRICS = [
  "max_reps",
  "total_reps",
] as const satisfies readonly ProgressMetric[];

const METRIC_RECORD_KINDS: Record<ProgressMetric, PersonalRecordKind | null> = {
  top_weight: "weight",
  estimated_one_rep_max: "estimated_one_rep_max",
  volume: null,
  total_reps: null,
  // Only offered when every set was at 0 kg, which is what "reps" compares.
  max_reps: "reps",
};

const getChange = (points: readonly ProgressPoint[]) => {
  const first = points.at(0);
  const last = points.at(-1);
  if (first === undefined || last === undefined || points.length < 2) {
    return null;
  }
  return {
    from: first.value,
    to: last.value,
    since: first.time,
    ...compareValues(first.value, last.value),
  };
};
