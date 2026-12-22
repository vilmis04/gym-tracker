import type {
  ActivityCalendar,
  ActivityDay,
  ActivityLevel,
  HeatmapDay,
  HeatmapWeek,
} from "./progress.types";

/**
 * The heatmap's weeks from the calendar's first Monday to today (E09-T05).
 * A day's level is its volume in quarters of the busiest day's, so the scale
 * is the reader's own. A day of only bodyweight sets, or none, has no volume
 * but still a session: level 1. With a tag filter the scale is of the matching
 * exercises, and a day without one is `unmatched`.
 */
export function buildHeatmapWeeks({
  firstDay,
  today,
  days,
}: ActivityCalendar): readonly HeatmapWeek[] {
  const activityByDate = new Map(days.map((day) => [day.date, day]));
  const mostVolumeKg = Math.max(
    0,
    ...days.map(({ volumeKg }) => Number(volumeKg)),
  );
  const lastTime = parseCalendarDay(today).getTime();
  const weeks: { date: string; days: HeatmapDay[] }[] = [];

  for (
    let time = parseCalendarDay(firstDay).getTime();
    time <= lastTime;
    time += DAY_MS
  ) {
    const date = new Date(time).toISOString().slice(0, ISO_DAY_LENGTH);
    const activity = activityByDate.get(date) ?? null;
    const day = {
      date,
      activity,
      level: getActivityLevel(activity, mostVolumeKg),
    };
    const week = weeks.at(-1);
    if (week === undefined || week.days.length === DAYS_PER_WEEK) {
      weeks.push({ date, days: [day] });
    } else {
      week.days.push(day);
    }
  }

  return weeks.map((week) => ({
    ...week,
    isMonthStart: week.days.some(({ date }) => date.endsWith("-01")),
  }));
}

/** "2026-12-17" as a `Date`, to format in UTC. */
export function parseCalendarDay(date: string): Date {
  return new Date(`${date}T00:00:00Z`);
}

const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS_PER_WEEK = 7;
const ISO_DAY_LENGTH = "2026-12-17".length;

const getActivityLevel = (
  activity: ActivityDay | null,
  mostVolumeKg: number,
): ActivityLevel => {
  if (activity === null) return 0;
  if (!activity.isMatch) return "unmatched";
  const share =
    mostVolumeKg === 0 ? 0 : Number(activity.volumeKg) / mostVolumeKg;
  if (share > 0.75) return 4;
  if (share > 0.5) return 3;
  return share > 0.25 ? 2 : 1;
};
