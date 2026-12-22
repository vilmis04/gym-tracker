import { describe, expect, it } from "vitest";

import { createExerciseAttempt } from "@tests/helpers/exercise-attempt";

import { buildExerciseProgress, getProgressMetrics } from "./exercise-progress";

import type { ExerciseAttempt, ProgressMetric } from "./progress.types";

const build = (attempts: readonly ExerciseAttempt[], metric: ProgressMetric) =>
  buildExerciseProgress({
    attempts,
    metric,
    range: "all",
    now: new Date("2026-12-22T12:00:00Z"),
    timeZone: "Europe/Vilnius",
  });

const createAttempts = (...sets: readonly string[]) =>
  sets.map((written, index) =>
    createExerciseAttempt({
      sets: written,
      sessionDate: `2026-12-0${index + 1}T12:00:00Z`,
    }),
  );

describe("getProgressMetrics", () => {
  it("offers only reps for an exercise always done with bodyweight", () => {
    expect(getProgressMetrics(createAttempts("0×10 0×8", "0×12"))).toEqual([
      "max_reps",
      "total_reps",
    ]);
  });

  it("offers the weighted metrics once any session had a weight", () => {
    expect(getProgressMetrics(createAttempts("0×10", "0×5 5×3"))).toEqual([
      "top_weight",
      "estimated_one_rep_max",
      "volume",
      "total_reps",
    ]);
  });
});

describe("buildExerciseProgress", () => {
  it.each([
    { metric: "top_weight", values: [60, 62.5], best: 62.5 },
    { metric: "estimated_one_rep_max", values: [76, 72.92], best: 76 },
    { metric: "volume", values: [880, 312.5], best: 880 },
    { metric: "total_reps", values: [16, 5], best: 16 },
    { metric: "max_reps", values: [8, 5], best: 8 },
  ] as const)(
    "takes $metric from the session's metrics",
    ({ metric, values, best }) => {
      const progress = build(createAttempts("60×8 50×8", "62.5×5"), metric);

      expect(progress.points.map(({ value }) => value)).toEqual(values);
      expect(progress.best).toBe(best);
    },
  );

  it("changes from the first session to the last, even below the best", () => {
    const { best, change } = build(
      createAttempts("80×5", "90×5", "70×5"),
      "top_weight",
    );

    expect(best).toBe(90);
    expect(change).toEqual({
      from: 80,
      to: 70,
      since: Date.parse("2026-12-01T12:00:00Z"),
      difference: -10,
      ratio: -0.125,
    });
  });

  it("has no percent from 0 kg, as when pull-ups get a weight", () => {
    const { change } = build(createAttempts("0×10", "5×6"), "top_weight");

    expect(change).toMatchObject({ difference: 5, ratio: null });
  });

  it("leaves sessions without an estimate out of its points only", () => {
    const { attempts, points, change } = build(
      createAttempts("0×10", "40×15", "50×10"),
      "estimated_one_rep_max",
    );

    expect(attempts).toHaveLength(3);
    expect(points.map(({ value }) => value)).toEqual([66.67]);
    expect(change).toBeNull();
  });

  it("is empty without sessions in the range", () => {
    expect(build([], "volume")).toEqual({
      attempts: [],
      points: [],
      best: null,
      change: null,
    });
  });

  it.each([
    { metric: "top_weight", isRecord: true },
    { metric: "estimated_one_rep_max", isRecord: false },
    { metric: "volume", isRecord: false },
    { metric: "total_reps", isRecord: false },
  ] as const)(
    "marks a weight record on $metric: $isRecord",
    ({ metric, isRecord }) => {
      const attempt = createExerciseAttempt({ records: ["weight"] });

      expect(build([attempt], metric).points[0]?.isRecord).toBe(isRecord);
    },
  );

  it("marks a reps record on Most reps, not on Total reps", () => {
    const attempt = createExerciseAttempt({ sets: "0×12", records: ["reps"] });

    expect(build([attempt], "max_reps").points[0]?.isRecord).toBe(true);
    expect(build([attempt], "total_reps").points[0]?.isRecord).toBe(false);
  });
});
