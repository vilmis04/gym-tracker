import { describe, expect, it } from "vitest";

import { createExerciseOverview } from "@tests/helpers/exercise-overview";

import { getExerciseTrend, sortExerciseOverviews } from "./exercise-overview";

const SQUAT = createExerciseOverview("Squat", "100×5 105×5 110×5");
const CURL = createExerciseOverview("Curl", "10×8 9×8 12×8");
const PRESS = createExerciseOverview("Šonai", "40×8 35×8");
const PULL_UP = createExerciseOverview("Pull-up", "0×8 5×6");
const PUSH_UP = createExerciseOverview("Push-up", "0×20 0×21", {
  isBodyweight: true,
});
const NEW = createExerciseOverview("Žingsniai", "60×8");
const EXERCISES = [NEW, PRESS, PULL_UP, PUSH_UP, SQUAT, CURL];

describe("getExerciseTrend", () => {
  it.each([
    { exercise: SQUAT, trend: { difference: 10, ratio: 0.1 } },
    { exercise: PRESS, trend: { difference: -5, ratio: -0.125 } },
    { exercise: PUSH_UP, trend: { difference: 1, ratio: 0.05 } },
    { exercise: PULL_UP, trend: { difference: 5, ratio: null } },
    { exercise: NEW, trend: null },
  ])("compares the last session with the first", ({ exercise, trend }) => {
    expect(getExerciseTrend(exercise)).toEqual(trend);
  });
});

describe("sortExerciseOverviews", () => {
  it.each([
    { sort: "last_done", order: EXERCISES },
    // 20%, 10%, 5%, from 0 kg, -12.5%, a single session.
    {
      sort: "most_improved",
      order: [CURL, SQUAT, PUSH_UP, PULL_UP, PRESS, NEW],
    },
    { sort: "name", order: [CURL, PULL_UP, PUSH_UP, SQUAT, PRESS, NEW] },
  ] as const)("sorts by $sort", ({ sort, order }) => {
    expect(
      sortExerciseOverviews(EXERCISES, sort, "lt").map(({ id }) => id),
    ).toEqual(order.map(({ id }) => id));
  });
});
