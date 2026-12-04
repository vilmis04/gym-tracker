/**
 * The value of an `<input type="datetime-local">` for `date`, in the
 * browser's time zone (what the picker shows): "2026-11-19T07:30".
 */
export function toDateTimeLocalValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * The time an `<input type="datetime-local">` value stands for, in the
 * browser's time zone; `null` for an empty or incomplete value.
 */
export function parseDateTimeLocalValue(value: string): Date | null {
  if (!DATE_TIME_LOCAL_REGEX.test(value)) return null;
  // Without an offset, a date-time string is read as local time.
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * The first full hour after `now`: the time the picker suggests for **Plan
 * for later** (18:05 → 19:00, 18:00 → 19:00).
 */
export function getNextFullHour(now: Date): Date {
  const nextHour = new Date(now);
  nextHour.setHours(now.getHours() + 1, 0, 0, 0);
  return nextHour;
}

// A minute-precision local date-time, e.g. "2026-11-19T07:30" or
// "2027-01-01T00:00" (seconds, which some browsers add, are allowed:
// "2026-11-19T07:30:15"); not "2026-11-19" or "".
const DATE_TIME_LOCAL_REGEX =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;
