import { z } from "zod";

import type {
  SessionTitleOptions,
  SessionTitleSource,
  Weekday,
} from "./sessions.types";

/** The `weekday` values of `sessions.defaultTitle` (an ICU `select`). */
export const WEEKDAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;

/**
 * The weekday of `date` in `timeZone` — the user's local day, so a session at
 * 00:30 on Wednesday in Vilnius is a Wednesday session although it is still
 * Tuesday in UTC. Picks the `sessions.defaultTitle` variant ("Tuesday
 * session" / "Antradienio treniruotė"); the language comes from the message.
 */
export function getWeekday(date: Date, timeZone: string): Weekday {
  const englishName = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    timeZone,
  }).format(date);
  return weekdaySchema.parse(englishName.toLowerCase());
}

/**
 * What a session is called: its own title, or the generated default for the
 * weekday it is scheduled on ("Tuesday session" / "Antradienio treniruotė",
 * E07-T02). The default isn't stored, so everyone sees it in their language.
 */
export function getSessionTitle(
  { title, scheduledAt }: SessionTitleSource,
  { timeZone, getDefaultTitle }: SessionTitleOptions,
): string {
  return title ?? getDefaultTitle(getWeekday(new Date(scheduledAt), timeZone));
}

const weekdaySchema = z.enum(WEEKDAYS);
