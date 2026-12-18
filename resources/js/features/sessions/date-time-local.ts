// The value of an <input type="datetime-local"> with minutes, in the
// browser's time zone, e.g. "2026-12-22T18:05"; not "2026-12-22 18:05".
const DATE_TIME_LOCAL_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

/** `date` as a datetime-local input's value, in the browser's time zone. */
export function toDateTimeLocalValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** A datetime-local input's value as a date; `null` when it isn't one. */
export function parseDateTimeLocalValue(value: string): Date | null {
  if (!DATE_TIME_LOCAL_REGEX.test(value)) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** The next full hour after `date`: where "Plan for later" starts the picker. */
export function getNextFullHour(date: Date): Date {
  const next = new Date(date);
  next.setHours(next.getHours() + 1, 0, 0, 0);
  return next;
}
