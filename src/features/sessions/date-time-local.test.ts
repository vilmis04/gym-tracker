import { describe, expect, it } from "vitest";

import {
  getNextFullHour,
  parseDateTimeLocalValue,
  toDateTimeLocalValue,
} from "./date-time-local";

// Dates are built from local parts, so the tests pass in any time zone.

describe("toDateTimeLocalValue", () => {
  it("writes the local date and time to the minute", () => {
    expect(toDateTimeLocalValue(new Date(2026, 10, 19, 7, 5, 42))).toBe(
      "2026-11-19T07:05",
    );
  });
});

describe("parseDateTimeLocalValue", () => {
  it("reads a value as local time", () => {
    expect(parseDateTimeLocalValue("2026-11-19T07:30")).toEqual(
      new Date(2026, 10, 19, 7, 30),
    );
    expect(parseDateTimeLocalValue("2026-11-19T07:30:15")).toEqual(
      new Date(2026, 10, 19, 7, 30, 15),
    );
  });

  it("is null for an empty, partial or impossible value", () => {
    expect(parseDateTimeLocalValue("")).toBeNull();
    expect(parseDateTimeLocalValue("2026-11-19")).toBeNull();
    expect(parseDateTimeLocalValue("2026-13-45T99:99")).toBeNull();
  });

  it("round-trips with toDateTimeLocalValue", () => {
    const value = "2027-01-01T00:00";
    const date = parseDateTimeLocalValue(value);

    expect(date && toDateTimeLocalValue(date)).toBe(value);
  });
});

describe("getNextFullHour", () => {
  it("is the next full hour, also from a full hour and across midnight", () => {
    expect(getNextFullHour(new Date(2026, 10, 19, 18, 5))).toEqual(
      new Date(2026, 10, 19, 19, 0),
    );
    expect(getNextFullHour(new Date(2026, 10, 19, 18, 0))).toEqual(
      new Date(2026, 10, 19, 19, 0),
    );
    expect(getNextFullHour(new Date(2026, 10, 19, 23, 30))).toEqual(
      new Date(2026, 10, 20, 0, 0),
    );
  });
});
