import type { ExerciseAttempt } from "@/features/progress/progress.types";
import { summarizeSets } from "@/lib/metrics/session-metrics";

import type { ExerciseAttemptStub } from "./helpers.types";

/**
 * An attempt at an exercise, from its sets written "60×8 57.5×7". The
 * metrics come from the metrics library, so they always belong to the sets.
 */
export const createExerciseAttempt = ({
  sets = "60×8",
  sessionDate = "2026-12-01T12:00:00Z",
  ...attempt
}: ExerciseAttemptStub = {}): ExerciseAttempt => {
  const metricSets = sets.split(" ").map((written) => {
    const [weight, reps] = written.split("×");
    return { weightKg: Number(weight).toFixed(2), reps: Number(reps) };
  });
  const metrics = summarizeSets(metricSets);
  if (metrics === null) throw new Error("An attempt needs a set");
  return {
    ...metrics,
    sessionId: `session-${sessionDate}`,
    sessionDate,
    sets: metricSets,
    records: [],
    canOpenSession: true,
    ...attempt,
  };
};
