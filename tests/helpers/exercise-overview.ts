import type { ExerciseOverview } from "@/features/progress/progress.types";

/**
 * An exercise of the progress overview named `displayName`, from its recent
 * top sets written "60×8 62.5×7".
 */
export const createExerciseOverview = (
  displayName: string,
  topSets: string,
  overview: Partial<ExerciseOverview> = {},
): ExerciseOverview => ({
  id: displayName,
  name: displayName,
  displayName,
  machineId: null,
  machineName: null,
  tags: [],
  lastDoneAt: "2026-12-18T12:00:00Z",
  isBodyweight: false,
  recentTopSets: topSets.split(" ").map((written) => {
    const [weight, reps] = written.split("×");
    return { weightKg: Number(weight).toFixed(2), reps: Number(reps) };
  }),
  ...overview,
});
