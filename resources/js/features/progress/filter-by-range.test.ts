import { describe, expect, it } from "vitest";

import { createExerciseAttempt } from "@tests/helpers/exercise-attempt";

import { filterByRange } from "./filter-by-range";

import type { ProgressRange } from "./progress.types";

const filterDates = ({
  sessionDates,
  range,
  now,
  timeZone = "Europe/Vilnius",
}: {
  sessionDates: readonly string[];
  range: ProgressRange;
  now: string;
  timeZone?: string;
}) =>
  filterByRange({
    attempts: sessionDates.map((sessionDate) =>
      createExerciseAttempt({ sessionDate }),
    ),
    range,
    now: new Date(now),
    timeZone,
  }).map(({ sessionDate }) => sessionDate);

describe("filterByRange", () => {
  it.each([
    { range: "1m", first: "2026-11-22T12:00:00Z" },
    { range: "3m", first: "2026-09-22T12:00:00Z" },
    { range: "6m", first: "2026-06-22T12:00:00Z" },
    { range: "1y", first: "2025-12-22T12:00:00Z" },
    { range: "all", first: "2025-12-21T12:00:00Z" },
  ] as const)(
    "starts $range on the same day of the earlier month",
    ({ range, first }) => {
      const sessionDates = [
        "2025-12-21T12:00:00Z",
        "2025-12-22T12:00:00Z",
        "2026-06-21T12:00:00Z",
        "2026-06-22T12:00:00Z",
        "2026-09-21T12:00:00Z",
        "2026-09-22T12:00:00Z",
        "2026-11-21T12:00:00Z",
        "2026-11-22T12:00:00Z",
        "2026-12-22T08:00:00Z",
      ];

      expect(
        filterDates({ sessionDates, range, now: "2026-12-22T09:00:00Z" }),
      ).toEqual(sessionDates.slice(sessionDates.indexOf(first)));
    },
  );

  it("counts the days of the reader's time zone", () => {
    // Midnight of September 22 in Vilnius (UTC+3) and a second before.
    const midnight = "2026-09-21T21:00:00Z";
    const sessionDates = ["2026-09-21T20:59:59Z", midnight];

    expect(
      filterDates({ sessionDates, range: "3m", now: "2026-12-22T09:00:00Z" }),
    ).toEqual([midnight]);
    expect(
      filterDates({
        sessionDates,
        range: "3m",
        now: "2026-12-22T09:00:00Z",
        timeZone: "America/New_York",
      }),
    ).toEqual([]);
    // Already December 23 in Vilnius, still the 22nd in UTC.
    expect(
      filterDates({ sessionDates, range: "3m", now: "2026-12-22T22:30:00Z" }),
    ).toEqual([]);
  });

  it("starts on the earlier month's last day when it is shorter", () => {
    const sessionDates = ["2026-02-27T12:00:00Z", "2026-02-28T12:00:00Z"];

    expect(
      filterDates({ sessionDates, range: "3m", now: "2026-05-31T09:00:00Z" }),
    ).toEqual(["2026-02-28T12:00:00Z"]);
  });
});
