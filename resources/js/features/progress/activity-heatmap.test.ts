import { describe, expect, it } from "vitest";

import { buildHeatmapWeeks } from "./activity-heatmap";

import type { ActivityDay } from "./progress.types";

const createDay = (date: string, volumeKg: string): ActivityDay => ({
  date,
  volumeKg,
  isMatch: true,
  sessions: [
    {
      id: date,
      title: null,
      status: "completed",
      scheduledAt: `${date}T12:00:00Z`,
      startedAt: `${date}T12:00:00Z`,
    },
  ],
});

describe("buildHeatmapWeeks", () => {
  it("has whole weeks from Monday that end today", () => {
    const weeks = buildHeatmapWeeks({
      firstDay: "2025-12-22",
      today: "2026-12-22",
      days: [],
    });

    expect(weeks).toHaveLength(53);
    expect(weeks.slice(0, -1).every(({ days }) => days.length === 7)).toBe(
      true,
    );
    expect(weeks.at(-1)?.days.map(({ date }) => date)).toEqual([
      "2026-12-21",
      "2026-12-22",
    ]);
    // Every month once, from January: December began before the first week.
    expect(
      weeks
        .filter(({ isMonthStart }) => isMonthStart)
        .map(({ days }) => days.at(-1)?.date.slice(0, 7)),
    ).toEqual(
      Array.from(
        { length: 12 },
        (_, index) => `2026-${String(index + 1).padStart(2, "0")}`,
      ),
    );
  });

  it("grades a day by its share of the busiest day's volume", () => {
    const [week] = buildHeatmapWeeks({
      firstDay: "2026-12-14",
      today: "2026-12-20",
      days: [
        createDay("2026-12-14", "0.00"),
        createDay("2026-12-15", "1000.00"),
        createDay("2026-12-16", "1000.50"),
        createDay("2026-12-17", "2500.00"),
        createDay("2026-12-19", "4000.00"),
      ],
    });

    expect(week?.days.map(({ level }) => level)).toEqual([1, 1, 2, 3, 0, 4, 0]);
  });

  it("still marks the days when all of them are bodyweight", () => {
    const [week] = buildHeatmapWeeks({
      firstDay: "2026-12-14",
      today: "2026-12-15",
      days: [createDay("2026-12-14", "0.00")],
    });

    expect(week?.days.map(({ level }) => level)).toEqual([1, 0]);
  });

  it("marks a day without a matching exercise, out of the scale", () => {
    const [week] = buildHeatmapWeeks({
      firstDay: "2026-12-14",
      today: "2026-12-16",
      days: [
        createDay("2026-12-14", "1000.00"),
        { ...createDay("2026-12-15", "0.00"), isMatch: false },
        createDay("2026-12-16", "0.00"),
      ],
    });

    expect(week?.days.map(({ level }) => level)).toEqual([4, "unmatched", 1]);
  });
});
