import { createTranslator } from "use-intl";
import { describe, expect, it } from "vitest";

import { createFormatPresets } from "@/lib/i18n/format/create-format-presets";
import type { Locale } from "@/lib/i18n/i18n.types";
import { MESSAGES } from "@/lib/i18n/messages";

import { formatSetCount, formatSetList, formatSetSummary } from "./format-sets";

const createPresets = (locale: Locale) =>
  createFormatPresets({
    locale,
    timeZone: "Europe/Vilnius",
    now: new Date("2026-12-21T12:00:00Z"),
    translate: createTranslator({
      locale,
      messages: MESSAGES[locale],
      namespace: "format",
    }),
  });

const SETS = [
  { weightKg: "60.00", reps: 8 },
  { weightKg: "60.00", reps: 8 },
  { weightKg: "57.50", reps: 7 },
];

describe("formatSetList", () => {
  it.each([
    { locale: "lt", text: "60×8, 60×8, 57,5×7", heavy: "1250,25×1, 0×12" },
    { locale: "en", text: "60×8, 60×8, 57.5×7", heavy: "1250.25×1, 0×12" },
  ] as const)(
    "writes weight × reps in order with $locale numbers",
    ({ locale, text, heavy }) => {
      const format = createPresets(locale);

      expect(formatSetList(SETS, format)).toBe(text);
      expect(
        formatSetList(
          [
            { weightKg: "1250.25", reps: 1 },
            { weightKg: "0.00", reps: 12 },
          ],
          format,
        ),
      ).toBe(heavy);
      expect(formatSetList([], format)).toBe("");
    },
  );

  it.each([
    { locale: "lt", text: "60×8 · 60×8 · 57,5×7" },
    { locale: "en", text: "60×8 · 60×8 · 57.5×7" },
  ] as const)(
    "joins the Last time line with dots in $locale",
    ({ locale, text }) => {
      expect(formatSetList(SETS, createPresets(locale), " · ")).toBe(text);
    },
  );
});

const createSummaryOptions = (locale: Locale) => ({
  format: createPresets(locale),
  translate: createTranslator({
    locale,
    messages: MESSAGES[locale],
    namespace: "logging",
  }),
});

const toSets = (sets: readonly (readonly [string, number])[]) =>
  sets.map(([weightKg, reps]) => ({ weightKg, reps }));

describe("formatSetSummary", () => {
  it.each([
    {
      locale: "en",
      same: "4 × 8 · 82.5 kg",
      mixed: "3 × 6–8 · 85 kg",
      bodyweight: "3 × 12",
      none: "Not started",
    },
    {
      locale: "lt",
      same: "4 × 8 · 82,5 kg",
      mixed: "3 × 6–8 · 85 kg",
      bodyweight: "3 × 12",
      none: "Nepradėta",
    },
  ] as const)(
    "sums up the sets in $locale",
    ({ locale, same, mixed, bodyweight, none }) => {
      const options = createSummaryOptions(locale);

      expect(
        formatSetSummary(
          toSets([
            ["80.00", 8],
            ["82.50", 8],
            ["82.50", 8],
            ["80.00", 8],
          ]),
          options,
        ),
      ).toBe(same);
      // Reps as a range, the heaviest set's weight.
      expect(
        formatSetSummary(
          toSets([
            ["80.00", 8],
            ["85.00", 6],
            ["82.50", 7],
          ]),
          options,
        ),
      ).toBe(mixed);
      expect(
        formatSetSummary(
          toSets([
            ["0.00", 12],
            ["0.00", 12],
            ["0.00", 12],
          ]),
          options,
        ),
      ).toBe(bodyweight);
      expect(formatSetSummary([], options)).toBe(none);
    },
  );
});

describe("formatSetCount", () => {
  it("counts the sets with their reps, nothing without sets", () => {
    expect(
      formatSetCount(
        toSets([
          ["80.00", 8],
          ["80.00", 8],
        ]),
      ),
    ).toBe("2 × 8");
    expect(
      formatSetCount(
        toSets([
          ["80.00", 10],
          ["85.00", 6],
        ]),
      ),
    ).toBe("2 × 6–10");
    expect(formatSetCount([])).toBeNull();
  });
});
