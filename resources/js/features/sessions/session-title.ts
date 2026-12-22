import * as z from "zod/mini";

// Weekdays as Intl writes them in English: the suffix of their
// `sessions.defaultTitle*` message keys.
const weekdaySchema = z.enum([
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
]);

type Weekday = z.infer<typeof weekdaySchema>;

/**
 * The weekday of `date` in `timeZone`, naming its generated session title
 * ("Tuesday" → `sessions.defaultTitleTuesday`: "Antradienio treniruotė" /
 * "Tuesday session"); the server picks the same key for the page title
 * (handlers/sessions).
 */
export function getWeekday(date: Date, timeZone: string): Weekday {
  const weekday = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    timeZone,
  }).format(date);
  return weekdaySchema.parse(weekday);
}
