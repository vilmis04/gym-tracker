import { createFormatter } from "use-intl";

import { FORMATS } from "./formats";

import type { FormatPresets, FormatPresetsOptions } from "./format.types";

/**
 * The presets behind `useFormat()`, on use-intl's
 * formatter (which caches its `Intl` formatters, so build this once per
 * locale / time zone, not per item). Negative durations count as 0.
 */
export function createFormatPresets({
  locale,
  timeZone,
  now,
  translate,
}: FormatPresetsOptions): FormatPresets {
  const formatter = createFormatter({
    locale,
    timeZone,
    now,
    formats: FORMATS,
  });

  const formatDuration = (minutes: number) => {
    const totalMinutes = Math.max(0, Math.round(minutes));
    const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
    const remainingMinutes = totalMinutes % MINUTES_PER_HOUR;
    if (hours === 0) {
      return translate("durationMinutes", { minutes: remainingMinutes });
    }
    if (remainingMinutes === 0) return translate("durationHours", { hours });
    return translate("durationHoursMinutes", {
      hours,
      minutes: remainingMinutes,
    });
  };

  const formatRecentDate = (value: Date | number) => {
    const isThisYear =
      formatter.dateTime(value, "year") === formatter.dateTime(now, "year");
    return isThisYear
      ? formatter.dateTime(value, "monthDay")
      : formatter.dateTime(value, "date");
  };

  return {
    weight: (kilograms) => formatter.number(kilograms, "weight"),
    weightValue: (kilograms) => formatter.number(kilograms, "weightValue"),
    signedWeight: (kilograms) => formatter.number(kilograms, "signedWeight"),
    signedCount: (count) => formatter.number(count, "signedCount"),
    signedPercent: (ratio) =>
      formatter.number(
        ratio,
        Math.abs(ratio) < SMALL_PERCENT_RATIO
          ? "signedSmallPercent"
          : "signedPercent",
      ),
    date: (value) => formatter.dateTime(value, "date"),
    dateTime: (value) => formatter.dateTime(value, "dateTime"),
    weekdayTime: (value) => formatter.dateTime(value, "weekdayTime"),
    time: (value) => formatter.dateTime(value, "time"),
    shortWeekday: (value) => formatter.dateTime(value, "shortWeekday"),
    dayOfMonth: (value) => formatter.dateTime(value, "dayOfMonth"),
    recentDate: formatRecentDate,
    shortMonth: (value) => formatter.dateTime(value, "shortMonth"),
    shortMonthDay: (value) => formatter.dateTime(value, "shortMonthDay"),
    shortMonthYear: (value) => formatter.dateTime(value, "shortMonthYear"),
    relative: (value) => formatter.relativeTime(value, now),
    duration: formatDuration,
  };
}

const MINUTES_PER_HOUR = 60;
const SMALL_PERCENT_RATIO = 0.01;
