import { describe, expect, it } from "vitest";

import { getWeekday } from "./session-title";

describe("getWeekday", () => {
  it("names the weekday in the given time zone", () => {
    // Tuesday 22:30 in UTC is already Wednesday 00:30 in Vilnius.
    const tuesdayNight = new Date("2026-12-22T22:30:00Z");
    expect(getWeekday(tuesdayNight, "UTC")).toBe("Tuesday");
    expect(getWeekday(tuesdayNight, "Europe/Vilnius")).toBe("Wednesday");
    expect(getWeekday(new Date("2026-12-20T12:00:00Z"), "UTC")).toBe("Sunday");
  });
});
