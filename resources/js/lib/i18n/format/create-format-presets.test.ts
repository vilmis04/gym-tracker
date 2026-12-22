import { createTranslator } from "use-intl";
import { describe, expect, it } from "vitest";

import { MESSAGES } from "../messages";
import { createFormatPresets } from "./create-format-presets";

import type { Locale } from "../i18n.types";

const NOW = new Date("2026-11-19T12:00:00Z");
// 07:30 in Vilnius (UTC+2 in November).
const SESSION_START = new Date("2026-11-17T05:30:00Z");

const createPresets = (locale: Locale, timeZone = "Europe/Vilnius") =>
  createFormatPresets({
    locale,
    timeZone,
    now: NOW,
    translate: createTranslator({
      locale,
      messages: MESSAGES[locale],
      namespace: "format",
    }),
  });

describe("createFormatPresets", () => {
  describe.each([
    {
      locale: "lt",
      weights: ["57,5 kg", "100 kg", "82,25 kg", "0,33 kg", "1 250,5 kg"],
      weightValues: ["57,5", "100", "82,25", "0,33", "1250,5"],
      recentDates: ["lapkričio 17 d.", "2025 m. gruodžio 10 d."],
      date: "2026 m. lapkričio 17 d.",
      dateTime: "2026 m. lapkričio 17 d. 07:30",
      dateTimeInNewYork: "2026 m. lapkričio 17 d. 00:30",
      weekdayTime: "07:30, antradienis",
      rowParts: ["07:30", "an", "17"],
      relatives: [
        "prieš 2 dienas",
        "prieš 3 valandas",
        "prieš 30 sekundžių",
        "po 3 dienų",
        "prieš 2 mėnesius",
      ],
      durations: ["1 val. 15 min.", "42 min.", "2 val.", "0 min.", "1 min."],
    },
    {
      locale: "en",
      weights: ["57.5 kg", "100 kg", "82.25 kg", "0.33 kg", "1,250.5 kg"],
      weightValues: ["57.5", "100", "82.25", "0.33", "1250.5"],
      recentDates: ["November 17", "December 10, 2025"],
      date: "November 17, 2026",
      dateTime: "November 17, 2026 at 07:30",
      dateTimeInNewYork: "November 17, 2026 at 00:30",
      weekdayTime: "Tuesday 07:30",
      rowParts: ["07:30", "Tue", "17"],
      relatives: [
        "2 days ago",
        "3 hours ago",
        "30 seconds ago",
        "in 3 days",
        "2 months ago",
      ],
      durations: ["1 h 15 min", "42 min", "2 h", "0 min", "1 min"],
    },
  ] as const)(
    "$locale",
    ({
      locale,
      weights,
      weightValues,
      recentDates,
      date,
      dateTime,
      dateTimeInNewYork,
      weekdayTime,
      rowParts,
      relatives,
      durations,
    }) => {
      const format = createPresets(locale);

      it("formats weights in kg with up to 2 decimals", () => {
        expect(
          [57.5, 100, 82.25, 0.333, 1250.5].map((kilograms) =>
            format.weight(kilograms),
          ),
        ).toEqual(weights);
        expect(
          [57.5, 100, 82.25, 0.333, 1250.5].map((kilograms) =>
            format.weightValue(kilograms),
          ),
        ).toEqual(weightValues);
      });

      it("formats recent dates without the year, older ones with it", () => {
        expect([
          format.recentDate(SESSION_START),
          format.recentDate(new Date("2025-12-10T17:00:00Z")),
        ]).toEqual(recentDates);
      });

      it("formats dates and date-times in the given time zone", () => {
        expect(format.date(SESSION_START)).toBe(date);
        expect(format.dateTime(SESSION_START)).toBe(dateTime);
        expect(format.dateTime(SESSION_START.getTime())).toBe(dateTime);
        expect(
          createPresets(locale, "America/New_York").dateTime(SESSION_START),
        ).toBe(dateTimeInNewYork);
        expect(format.weekdayTime(SESSION_START)).toBe(weekdayTime);
        expect([
          format.time(SESSION_START),
          format.shortWeekday(SESSION_START),
          format.dayOfMonth(SESSION_START),
        ]).toEqual(rowParts);
      });

      it("formats relative times from now in the best-fitting unit", () => {
        expect(
          [
            "2026-11-17T12:00:00Z",
            "2026-11-19T09:00:00Z",
            "2026-11-19T11:59:30Z",
            "2026-11-22T12:00:00Z",
            "2026-10-01T12:00:00Z",
          ].map((value) => format.relative(new Date(value))),
        ).toEqual(relatives);
      });

      it("formats durations in hours and minutes, rounded, never negative", () => {
        expect(
          [75, 42, 120, -5, 0.6].map((minutes) => format.duration(minutes)),
        ).toEqual(durations);
      });
    },
  );

  it.each([
    {
      locale: "lt",
      weights: ["+2,5 kg", "−2,5 kg", "0 kg"],
      counts: ["+4", "−4", "0"],
      percents: ["+14 %", "−3 %", "+0,3 %", "0 %"],
      dates: ["11-17", "2026-11", "11"],
    },
    {
      locale: "en",
      weights: ["+2.5 kg", "-2.5 kg", "0 kg"],
      counts: ["+4", "-4", "0"],
      percents: ["+14%", "-3%", "+0.3%", "0%"],
      dates: ["Nov 17", "Nov 2026", "Nov"],
    },
  ] as const)(
    "writes changes with their sign and a chart's short dates in $locale",
    ({ locale, weights, counts, percents, dates }) => {
      const format = createPresets(locale);
      // Intl separates numbers from units with no-break spaces.
      const readAll = (values: readonly string[]) =>
        values.map((value) => value.replaceAll("\u00a0", " "));

      expect(readAll([2.5, -2.5, 0].map(format.signedWeight))).toEqual(weights);
      expect([4, -4, 0].map(format.signedCount)).toEqual(counts);
      expect(
        readAll([0.138, -0.029, 0.003, 0].map(format.signedPercent)),
      ).toEqual(percents);
      expect([
        format.shortMonthDay(SESSION_START),
        format.shortMonthYear(SESSION_START),
        format.shortMonth(SESSION_START),
      ]).toEqual(dates);
    },
  );
});
