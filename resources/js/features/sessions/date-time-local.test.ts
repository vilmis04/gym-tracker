import { describe, expect, it } from "vitest";

import {
  getNextFullHour,
  parseDateTimeLocalValue,
  toDateTimeLocalValue,
} from "./date-time-local";

describe("datetime-local values", () => {
  it("writes and reads the browser's local time to the minute", () => {
    const date = new Date(2026, 11, 22, 8, 5, 42);
    expect(toDateTimeLocalValue(date)).toBe("2026-12-22T08:05");
    expect(parseDateTimeLocalValue("2026-12-22T08:05")).toEqual(
      new Date(2026, 11, 22, 8, 5),
    );
  });

  it.each(["", "2026-12-22", "2026-12-22 08:05", "2026-13-45T99:99", "x"])(
    "reads %j as no date",
    (value) => {
      expect(parseDateTimeLocalValue(value)).toBeNull();
    },
  );

  it("finds the next full hour", () => {
    expect(getNextFullHour(new Date(2026, 11, 22, 23, 5))).toEqual(
      new Date(2026, 11, 23, 0, 0),
    );
    expect(getNextFullHour(new Date(2026, 11, 22, 8, 0))).toEqual(
      new Date(2026, 11, 22, 9, 0),
    );
  });
});
