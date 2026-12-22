import type { Locale } from "../i18n.types";
import type { createTranslator, Messages } from "use-intl";

/**
 * The app's formatting presets (E03-T03), from `useFormat()` (client) or
 * `getFormat()` (server). Times are shown in the user's time zone. The
 * method names are the API the epic specifies (docs/epics/E03-i18n.md).
 */
export type FormatPresets = {
  /** Kilograms: "57,5 kg" (lt) / "57.5 kg" (en). */
  weight: (kilograms: number) => string;
  /** Kilograms without the unit or grouping: "1250,5" (lt) / "1250.5" (en). */
  weightValue: (kilograms: number) => string;
  /** A change in kilograms: "+2,5 kg" / "+2.5 kg"; 0 has no sign. */
  signedWeight: (kilograms: number) => string;
  /** A change of a count: "+4"; 0 has no sign. */
  signedCount: (count: number) => string;
  /**
   * A change as a share (0.14): "+14 %" / "+14%", with one decimal under 1%.
   */
  signedPercent: (ratio: number) => string;
  /** "2026 m. lapkričio 17 d." / "November 17, 2026". */
  date: (value: Date | number) => string;
  /** "2026 m. lapkričio 17 d. 07:30" / "November 17, 2026 at 07:30". */
  dateTime: (value: Date | number) => string;
  /** "07:30, antradienis" / "Tuesday 07:30". */
  weekdayTime: (value: Date | number) => string;
  /** A 24-hour time: "07:30". */
  time: (value: Date | number) => string;
  /** "an" / "Tue". */
  shortWeekday: (value: Date | number) => string;
  /** "17". */
  dayOfMonth: (value: Date | number) => string;
  /**
   * The day and month in the current year ("gruodžio 10 d." / "December
   * 10"), the whole date in another (as `date`).
   */
  recentDate: (value: Date | number) => string;
  /** For the activity heatmap: "11" / "Nov". */
  shortMonth: (value: Date | number) => string;
  /** For a chart's axis: "11-17" / "Nov 17". */
  shortMonthDay: (value: Date | number) => string;
  /** For a chart's axis: "2026-11" / "Nov 2026". */
  shortMonthYear: (value: Date | number) => string;
  /** Relative to now, in the best-fitting unit: "prieš 2 dienas" / "2 days ago". */
  relative: (value: Date | number) => string;
  /** Rounded to whole minutes: "1 val. 15 min." / "1 h 15 min", "42 min". */
  duration: (minutes: number) => string;
};

export type FormatPresetsOptions = {
  locale: Locale;
  timeZone: string;
  /** The reference time of `relative()`. */
  now: Date;
  translate: FormatTranslator;
};

export type UseFormatOptions = {
  /** Instead of the reader's. */
  fixedTimeZone?: string;
};

/** The `format` namespace's translator, from `useTranslations` or `getTranslations`. */
type FormatTranslator = ReturnType<typeof createTranslator<Messages, "format">>;
