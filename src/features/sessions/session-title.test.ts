import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

import type { Locale } from "@/lib/i18n/i18n.types";
import { MESSAGES } from "@/lib/i18n/messages";

import { getSessionTitle, getWeekday, WEEKDAYS } from "./session-title";

import type { Weekday } from "./sessions.types";

// Tuesday 17 November 2026, 22:30 UTC: already Wednesday 00:30 in Vilnius.
const LATE_TUESDAY_UTC = "2026-11-17T22:30:00Z";

const createOptions = (locale: Locale, timeZone = "Europe/Vilnius") => {
  const translate = createTranslator({
    locale,
    messages: MESSAGES[locale],
    namespace: "sessions",
  });
  return {
    timeZone,
    getDefaultTitle: (weekday: Weekday) =>
      translate("defaultTitle", { weekday }),
  };
};

describe("getWeekday", () => {
  it("is the weekday in the given time zone", () => {
    const date = new Date(LATE_TUESDAY_UTC);

    expect(getWeekday(date, "UTC")).toBe("tuesday");
    expect(getWeekday(date, "Europe/Vilnius")).toBe("wednesday");
  });

  it("covers every day of the week", () => {
    const days = Array.from({ length: 7 }, (_, index) =>
      getWeekday(new Date(Date.UTC(2026, 10, 16 + index, 12)), "UTC"),
    );

    expect(days).toEqual(WEEKDAYS);
  });
});

describe("getSessionTitle", () => {
  it("is the session's own title when it has one", () => {
    expect(
      getSessionTitle(
        { title: "Leg day", scheduledAt: LATE_TUESDAY_UTC, startedAt: null },
        createOptions("lt"),
      ),
    ).toBe("Leg day");
  });

  it("is the default for the local weekday in the active language", () => {
    const session = {
      title: null,
      scheduledAt: LATE_TUESDAY_UTC,
      startedAt: null,
    };

    expect(getSessionTitle(session, createOptions("en"))).toBe(
      "Wednesday session",
    );
    expect(getSessionTitle(session, createOptions("lt"))).toBe(
      "Trečiadienio treniruotė",
    );
    expect(getSessionTitle(session, createOptions("lt", "UTC"))).toBe(
      "Antradienio treniruotė",
    );
  });

  it("follows the day the session started, not the planned one", () => {
    const session = {
      title: null,
      scheduledAt: LATE_TUESDAY_UTC,
      // Thursday 19 November 2026, 07:00 in Vilnius.
      startedAt: "2026-11-19T05:00:00Z",
    };

    expect(getSessionTitle(session, createOptions("en"))).toBe(
      "Thursday session",
    );
  });

  it("has a default title for every weekday in both languages", () => {
    for (const locale of ["en", "lt"] as const) {
      const { getDefaultTitle } = createOptions(locale);
      const titles = WEEKDAYS.map((weekday) => getDefaultTitle(weekday));

      expect(new Set(titles).size).toBe(WEEKDAYS.length);
    }
  });
});
