import { describe, expect, it } from "vitest";

import {
  getExerciseProgressPath,
  parseProgressSelection,
} from "./progress-paths";

import type { ProgressMetric, ProgressSelection } from "./progress.types";

const PATH = "/lt/progress/exercise/bench";

describe("getExerciseProgressPath", () => {
  it.each<{ selection?: ProgressSelection; path: string }>([
    { path: PATH },
    { selection: { metric: null, range: "3m" }, path: PATH },
    {
      selection: { metric: "volume", range: "1y" },
      path: `${PATH}?metric=volume&range=1y`,
    },
    { selection: { metric: null, range: "all" }, path: `${PATH}?range=all` },
  ])("writes $path", ({ selection, path }) => {
    expect(getExerciseProgressPath("lt", "bench", selection)).toBe(path);
  });
});

describe("parseProgressSelection", () => {
  it.each<ProgressMetric>([
    "top_weight",
    "estimated_one_rep_max",
    "volume",
    "total_reps",
    "max_reps",
  ])("reads back %s with its range", (metric) => {
    const selection = { metric, range: "6m" } as const;

    expect(
      parseProgressSelection(getExerciseProgressPath("en", "id", selection)),
    ).toEqual(selection);
  });

  it.each([
    "",
    "?metric=&range=",
    "?metric=toString&range=2w",
    "?metric=Volume&range=3M",
  ])("falls back to the defaults for %j", (query) => {
    expect(parseProgressSelection(`${PATH}${query}`)).toEqual({
      metric: null,
      range: "3m",
    });
  });

  it("keeps the part it knows", () => {
    expect(parseProgressSelection(`${PATH}?metric=x&range=1m`)).toEqual({
      metric: null,
      range: "1m",
    });
  });
});
