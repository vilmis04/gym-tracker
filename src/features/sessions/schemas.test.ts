import { describe, expect, it } from "vitest";

import {
  createSessionInputSchema,
  isPlannedTimeValid,
  MAX_INVITEE_COUNT,
  newSessionSearchParamsSchema,
  sessionHistoryCursorSchema,
  sessionHistoryRowSchema,
  sessionsSearchParamsSchema,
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

describe("sessionsSearchParamsSchema", () => {
  it.each([
    [{ tab: "invitations" }, "invitations"],
    [{ tab: "history" }, "history"],
    [{}, "upcoming"],
    [{ tab: "unknown" }, "upcoming"],
    [{ tab: ["history", "invitations"] }, "upcoming"],
  ])("reads %j as %s", (searchParams, tab) => {
    expect(sessionsSearchParamsSchema.parse(searchParams)).toEqual({ tab });
  });
});

describe("sessionHistoryCursorSchema", () => {
  it("keeps the database's timestamp text as it is (microseconds included)", () => {
    const cursor = {
      happenedAt: "2026-11-14T08:00:00.123456+00:00",
      sessionId: "5b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e",
    };

    expect(sessionHistoryCursorSchema.parse(cursor)).toEqual(cursor);
    expect(
      sessionHistoryCursorSchema.safeParse({ ...cursor, happenedAt: "today" })
        .success,
    ).toBe(false);
    expect(
      sessionHistoryCursorSchema.safeParse({ ...cursor, extra: true }).success,
    ).toBe(false);
  });
});

describe("sessionHistoryRowSchema", () => {
  it("maps a list_session_history row", () => {
    expect(
      sessionHistoryRowSchema.parse({
        id: "5b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e",
        title: null,
        status: "cancelled",
        scheduled_at: "2026-11-14T08:00:00+00:00",
        started_at: null,
        happened_at: "2026-11-14T08:00:00+00:00",
      }),
    ).toEqual({
      id: "5b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e",
      title: null,
      status: "cancelled",
      scheduledAt: "2026-11-14T08:00:00+00:00",
      startedAt: null,
      happenedAt: "2026-11-14T08:00:00+00:00",
    });
  });
});
