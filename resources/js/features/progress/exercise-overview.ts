import type { Locale } from "@/lib/i18n/i18n.types";

import { compareValues } from "./exercise-progress";

import type {
  ExerciseOverview,
  ExerciseSort,
  ValueChange,
} from "./progress.types";

/**
 * What the sparkline draws: the top weight of each of the last sessions, or
 * its most reps for an exercise only done with bodyweight, as the exercise's
 * own page opens on.
 */
export function getSparklineValues({
  isBodyweight,
  recentTopSets,
}: ExerciseOverview): readonly number[] {
  return recentTopSets.map(({ weightKg, reps }) =>
    isBodyweight ? reps : Number(weightKg),
  );
}

/** From the sparkline's first session to its last; `null` with only one. */
export function getExerciseTrend(
  exercise: ExerciseOverview,
): ValueChange | null {
  const [first, ...later] = getSparklineValues(exercise);
  const last = later.at(-1);
  return first === undefined || last === undefined
    ? null
    : compareValues(first, last);
}

/**
 * - `last_done`: as the server answers them.
 * - `most_improved`: by the trend's percent, so a light exercise can lead a
 *   heavy one. One that started from 0 kg has no percent and comes after
 *   those that grew, before those that didn't; a single session is last.
 * - `name`: in the locale's order.
 */
export function sortExerciseOverviews(
  exercises: readonly ExerciseOverview[],
  sort: ExerciseSort,
  locale: Locale,
): readonly ExerciseOverview[] {
  if (sort === "last_done") return exercises;

  if (sort === "name") {
    const collator = new Intl.Collator(locale);
    return exercises.toSorted((first, second) =>
      collator.compare(first.displayName, second.displayName),
    );
  }

  const improvements = new Map(
    exercises.map((exercise) => [exercise.id, getExerciseTrend(exercise)]),
  );
  return exercises.toSorted((first, second) =>
    compareImprovement(
      improvements.get(first.id) ?? null,
      improvements.get(second.id) ?? null,
    ),
  );
}

/** Negative when `first` improved more. */
const compareImprovement = (
  first: ValueChange | null,
  second: ValueChange | null,
) => {
  if (first === null || second === null) {
    return Number(first === null) - Number(second === null);
  }
  return (
    (second.ratio ?? 0) - (first.ratio ?? 0) ||
    second.difference - first.difference
  );
};
