import type { ExerciseAttempt, FilterByRangeInput } from "./progress.types";

/** The ranges in the order they are offered, shortest first. */
export const PROGRESS_RANGES = ["1m", "3m", "6m", "1y", "all"] as const;

/**
 * The attempts of the last 1, 3, 6 or 12 calendar months, by the days of
 * `timeZone` (the reader's): on December 22, 3 months start with the whole of
 * September 22. A day the earlier month doesn't have becomes its last one
 * (May 31 → February 28).
 */
export function filterByRange({
  attempts,
  range,
  now,
  timeZone,
}: FilterByRangeInput): readonly ExerciseAttempt[] {
  if (range === "all") return attempts;

  // One formatter for every attempt: building one is slow.
  const dayFormatter = new Intl.DateTimeFormat("en", {
    timeZone,
    calendar: "gregory",
    numberingSystem: "latn",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
  const today = readCalendarDay(dayFormatter, now);
  const firstDay = toDayNumber(
    subtractMonths(today, RANGE_MONTH_COUNTS[range]),
  );
  return attempts.filter(
    ({ sessionDate }) =>
      toDayNumber(readCalendarDay(dayFormatter, new Date(sessionDate))) >=
      firstDay,
  );
}

interface CalendarDay {
  year: number;
  /** 1 to 12. */
  month: number;
  day: number;
}

const RANGE_MONTH_COUNTS = { "1m": 1, "3m": 3, "6m": 6, "1y": 12 } as const;

const readCalendarDay = (
  dayFormatter: Intl.DateTimeFormat,
  date: Date,
): CalendarDay => {
  const parts = dayFormatter.formatToParts(date);
  const readPart = (partType: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find(({ type }) => type === partType)?.value);
  return {
    year: readPart("year"),
    month: readPart("month"),
    day: readPart("day"),
  };
};

const subtractMonths = (
  { year, month, day }: CalendarDay,
  monthCount: number,
): CalendarDay => {
  const monthsSinceYearZero = year * 12 + (month - 1) - monthCount;
  const earlierYear = Math.floor(monthsSinceYearZero / 12);
  const earlierMonth = (monthsSinceYearZero % 12) + 1;
  // Day 0 of the next month is this month's last.
  const lastDay = new Date(Date.UTC(earlierYear, earlierMonth, 0)).getUTCDate();
  return {
    year: earlierYear,
    month: earlierMonth,
    day: Math.min(day, lastDay),
  };
};

/** Days in calendar order as numbers: 2026-09-22 → 20260922. */
const toDayNumber = ({ year, month, day }: CalendarDay) =>
  year * 10_000 + month * 100 + day;
