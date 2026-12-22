import { describe, expect, it } from "vitest";

import { TagSlug } from "@/lib/tags/tag-slug";

import {
  getExerciseProgressPath,
  getProgressOverviewPath,
  parseProgressOverviewSelection,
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

describe("the overview's URL", () => {
  it.each([
    {
      path: "/lt/progress",
      selection: { tab: "exercises", sort: "last_done", tags: [] },
    },
    {
      path: "/lt/progress?tab=sessions&sort=most_improved",
      selection: { tab: "sessions", sort: "most_improved", tags: [] },
    },
    {
      path: "/lt/progress?sort=name",
      selection: { tab: "exercises", sort: "name", tags: [] },
    },
    {
      path: "/lt/progress?tab=sessions&sort=name&tags=back,legs",
      selection: {
        tab: "sessions",
        sort: "name",
        tags: [TagSlug.BACK, TagSlug.LEGS],
      },
    },
  ] as const)("writes and reads $path", ({ path, selection }) => {
    expect(getProgressOverviewPath("lt", selection)).toBe(path);
    expect(parseProgressOverviewSelection(path)).toEqual(selection);
  });

  it("falls back to the defaults on unknown values", () => {
    expect(
      parseProgressOverviewSelection("/lt/progress?tab=map&sort=weight"),
    ).toEqual({ tab: "exercises", sort: "last_done", tags: [] });
  });

  it.each(["legs,back", "back,legs", " legs,nonsense,,back,legs,Chest"])(
    "reads the tags of %j once each, in one order",
    (tags) => {
      const selection = parseProgressOverviewSelection(
        `/lt/progress?tags=${encodeURIComponent(tags)}`,
      );

      expect(selection.tags).toEqual([TagSlug.BACK, TagSlug.LEGS]);
      expect(getProgressOverviewPath("en", selection)).toBe(
        "/en/progress?tags=back,legs",
      );
    },
  );

  it("writes the tags in one order", () => {
    expect(
      getProgressOverviewPath("en", {
        tab: "exercises",
        sort: "last_done",
        tags: [TagSlug.LEGS, TagSlug.BACK],
      }),
    ).toBe("/en/progress?tags=back,legs");
  });
});
