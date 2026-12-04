import { describe, expect, it } from "vitest";

import {
  createSessionInputSchema,
  isPlannedTimeValid,
  MAX_INVITEE_COUNT,
  newSessionSearchParamsSchema,
} from "./schemas";

const MINUTE_MILLISECONDS = 60 * 1000;

const minutesFromNow = (minutes: number) =>
  new Date(Date.now() + minutes * MINUTE_MILLISECONDS);

describe("createSessionInputSchema", () => {
  it("trims the title and location and leaves empty ones out", () => {
    expect(
      createSessionInputSchema.parse({
        status: "active",
        title: "  Leg day ",
        location: "   ",
      }),
    ).toEqual({
      status: "active",
      title: "Leg day",
      location: undefined,
      inviteeIds: [],
    });
  });

  it("needs a future time for a planned session, not for Start now", () => {
    const planned = createSessionInputSchema.safeParse({
      status: "planned",
      scheduledAt: minutesFromNow(-10).toISOString(),
    });
    expect(planned.success).toBe(false);
    expect(planned.error?.issues[0]?.path).toEqual(["scheduledAt"]);

    expect(
      createSessionInputSchema.safeParse({
        status: "planned",
        scheduledAt: minutesFromNow(30).toISOString(),
      }).success,
    ).toBe(true);
    expect(
      createSessionInputSchema.safeParse({
        status: "active",
        scheduledAt: minutesFromNow(30).toISOString(),
      }).success,
    ).toBe(false);
  });

  it("rejects other statuses, long texts and too many invitees", () => {
    const invalidInputs = [
      { status: "completed" },
      { status: "active", title: "x".repeat(101) },
      { status: "active", location: "x".repeat(101) },
      {
        status: "active",
        inviteeIds: Array.from(
          { length: MAX_INVITEE_COUNT + 1 },
          (_, index) => `user_${index}`,
        ),
      },
      { status: "active", inviteeIds: [""] },
    ];

    for (const input of invalidInputs) {
      expect(createSessionInputSchema.safeParse(input).success).toBe(false);
    }
  });
});

describe("isPlannedTimeValid", () => {
  it("allows the current minute, not earlier", () => {
    const now = new Date("2026-12-04T18:05:40Z");

    expect(isPlannedTimeValid(new Date("2026-12-04T18:05:00Z"), now)).toBe(
      true,
    );
    expect(isPlannedTimeValid(new Date("2026-12-04T18:04:00Z"), now)).toBe(
      false,
    );
  });
});

describe("newSessionSearchParamsSchema", () => {
  it("reads one buddy id and ignores anything else", () => {
    expect(newSessionSearchParamsSchema.parse({ buddy: "user_ona" })).toEqual({
      buddy: "user_ona",
    });
    expect(newSessionSearchParamsSchema.parse({})).toEqual({});
    expect(
      newSessionSearchParamsSchema.parse({ buddy: ["user_ona", "user_jonas"] }),
    ).toEqual({ buddy: undefined });
    expect(newSessionSearchParamsSchema.parse({ buddy: "" })).toEqual({
      buddy: undefined,
    });
  });
});
