import { describe, expect, it } from "vitest";

import { isWithinSessionEditWindow } from "./session-edit-window";

const NOW = new Date("2026-12-04T12:00:00Z");

describe("isWithinSessionEditWindow", () => {
  it("is true for 7 days after completion, then false", () => {
    expect(isWithinSessionEditWindow("2026-11-28T12:00:00Z", NOW)).toBe(true);
    expect(isWithinSessionEditWindow("2026-11-27T12:00:01Z", NOW)).toBe(true);
    expect(isWithinSessionEditWindow("2026-11-27T12:00:00Z", NOW)).toBe(false);
    expect(isWithinSessionEditWindow("2026-11-26T12:00:00Z", NOW)).toBe(false);
  });

  it("is false for a session that isn't completed", () => {
    expect(isWithinSessionEditWindow(null, NOW)).toBe(false);
  });
});
