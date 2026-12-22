import { describe, expect, it } from "vitest";

import type { SessionParticipant } from "@/features/sessions/sessions.types";

import { orderLoggingParticipants } from "./logging-participants";

const createParticipant = (
  id: string,
  inviteStatus: SessionParticipant["inviteStatus"],
): SessionParticipant => ({
  user: { id, displayName: `User ${id}`, avatarUrl: null },
  role: id === "1" ? "owner" : "participant",
  inviteStatus,
  respondedAt: null,
});

describe("orderLoggingParticipants", () => {
  it("puts the signed-in user first and leaves out who isn't in", () => {
    const participants = [
      createParticipant("1", "accepted"),
      createParticipant("2", "invited"),
      createParticipant("3", "accepted"),
      createParticipant("4", "left"),
    ];

    expect(
      orderLoggingParticipants(participants, "3").map(({ id }) => id),
    ).toEqual(["3", "1"]);
    expect(
      orderLoggingParticipants(participants, undefined).map(({ id }) => id),
    ).toEqual(["1", "3"]);
  });
});
