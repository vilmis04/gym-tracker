import { createTranslator } from "use-intl";
import { describe, expect, it } from "vitest";

import { createFormatPresets } from "@/lib/i18n/format/create-format-presets";
import type { Locale } from "@/lib/i18n/i18n.types";
import { MESSAGES } from "@/lib/i18n/messages";

import { formatSetList } from "./format-sets";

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
});
