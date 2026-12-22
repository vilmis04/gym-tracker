import type { Formats } from "use-intl";

/**
 * The app's named use-intl formats (E03-T03), given to the `IntlProvider` in
 * `resources/js/app.tsx`, so
 * `useFormatter().dateTime(value, "date")` and `useFormat().date(value)`
 * agree. Names are type-checked (`Formats` in `resources/js/global.d.ts`).
 *
 * - `weight`: kilograms with up to 2 decimals, like `sets.weight_kg
 *   numeric(6,2)` and the NumberStepper weight preset ("57,5 kg" / "57.5 kg").
 * - `weightValue`: the same number without the unit or grouping, for sets
 *   written "57,5×7" in a comma-separated list (a "1,250" would split).
 * - `signedWeight`, `signedCount`, `signedPercent`: a change with its sign,
 *   "+2,5 kg", "−4", "+14 %" / "+2.5 kg", "-4", "+14%"; `signedSmallPercent`
 *   is for changes under 1%, which would round to 0.
 * - `date`: "2026 m. lapkričio 17 d." / "November 17, 2026".
 * - `dateTime`: the date and a 24-hour time, as on the mock-ups ("07:30"):
 *   "2026 m. lapkričio 17 d. 07:30" / "November 17, 2026 at 07:30".
 * - `weekdayTime`: the weekday and a 24-hour time, as the new session
 *   form's "Now · Tuesday 18:05": "07:30, antradienis" / "Tuesday 07:30".
 * - `time`, `shortWeekday`, `dayOfMonth`: the parts of the Sessions page's
 *   rows ("07:30"; "an" / "Tue"; "17").
 * - `monthDay`, `year`: `recentDate()`'s "gruodžio 10 d." / "December 10"
 *   and the year it compares (Lithuanian's short month is numeric, "12-10",
 *   so the month is long in both).
 * - `shortMonth`: the activity heatmap's months, "12" / "Dec".
 * - `shortMonthDay`, `shortMonthYear`: a chart's dates, where room is tight:
 *   "12-10", "2026-12" / "Dec 10", "Dec 2026".
 */
export const FORMATS = {
  number: {
    weight: { style: "unit", unit: "kilogram", maximumFractionDigits: 2 },
    weightValue: { maximumFractionDigits: 2, useGrouping: false },
    signedWeight: {
      style: "unit",
      unit: "kilogram",
      maximumFractionDigits: 2,
      signDisplay: "exceptZero",
    },
    signedCount: { maximumFractionDigits: 0, signDisplay: "exceptZero" },
    signedPercent: {
      style: "percent",
      maximumFractionDigits: 0,
      signDisplay: "exceptZero",
    },
    signedSmallPercent: {
      style: "percent",
      maximumFractionDigits: 1,
      signDisplay: "exceptZero",
    },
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
    shortWeekday: { weekday: "short" },
    dayOfMonth: { day: "numeric" },
    monthDay: { month: "long", day: "numeric" },
    year: { year: "numeric" },
    shortMonth: { month: "short" },
    shortMonthDay: { month: "short", day: "numeric" },
    shortMonthYear: { year: "numeric", month: "short" },
  },
} as const satisfies Formats;
