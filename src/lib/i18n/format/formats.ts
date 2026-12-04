import type { Formats } from "next-intl";

/**
 * The app's named next-intl formats (E03-T03), shared by the server and the
 * client through the request config (`src/lib/i18n/request.ts`), so
 * `useFormatter().dateTime(value, "date")` and `useFormat().date(value)`
 * agree. Names are type-checked (`Formats` in `src/global.d.ts`).
 *
 * - `weight`: kilograms with up to 2 decimals, like `sets.weight_kg
 *   numeric(6,2)` and the NumberStepper weight preset ("57,5 kg" / "57.5 kg").
 * - `date`: "2026 m. lapkričio 17 d." / "November 17, 2026".
 * - `dateTime`: the date and a 24-hour time, as on the mock-ups ("07:30"):
 *   "2026 m. lapkričio 17 d. 07:30" / "November 17, 2026 at 07:30".
 * - `weekdayTime`: the weekday and a 24-hour time, as the New session form's
 *   "Now · Tuesday 18:05" (E07-T02), in each language's order: "07:30,
 *   antradienis" / "Tuesday 07:30".
 * - `time`: a 24-hour time, "07:30" (E07-T03: session rows).
 * - `weekdayShort`: "an" / "Tue", `dayOfMonth`: "17" (E07-T03: a session
 *   row's date column, as on the Sessions mock-up).
 * - `monthYear`: "2026 m. lapkritis" / "November 2026" (E07-T03: History's
 *   month headings).
 */
export const FORMATS = {
  number: {
    weight: { style: "unit", unit: "kilogram", maximumFractionDigits: 2 },
  },
  dateTime: {
    date: { year: "numeric", month: "long", day: "numeric" },
    dateTime: {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    },
    weekdayTime: {
      weekday: "long",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    },
    time: { hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
    weekdayShort: { weekday: "short" },
    dayOfMonth: { day: "numeric" },
    monthYear: { year: "numeric", month: "long" },
  },
} as const satisfies Formats;
