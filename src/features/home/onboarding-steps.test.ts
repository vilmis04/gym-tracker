import { describe, expect, it } from "vitest";

import { getOnboardingSteps } from "./onboarding-steps";

const ACTIVE_SESSION_ID = "6a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";

describe("getOnboardingSteps", () => {
  it("starts a brand-new user at Add a gym buddy, each step leading to its screen", () => {
    expect(
      getOnboardingSteps("en", {
        buddyCount: 0,
        completedSessionCount: 0,
        activeSessionId: null,
      }),
    ).toEqual([
      { key: "addBuddy", state: "next", href: "/en/buddies" },
      { key: "startSession", state: "upcoming", href: "/en/sessions/new" },
      { key: "logSet", state: "upcoming", href: "/en/sessions/new" },
    ]);
  });

  it("moves on to the first session once the user has a buddy", () => {
    expect(
      getOnboardingSteps("lt", {
        buddyCount: 2,
        completedSessionCount: 0,
        activeSessionId: null,
      }),
    ).toEqual([
      { key: "addBuddy", state: "done", href: "/lt/buddies" },
      { key: "startSession", state: "next", href: "/lt/sessions/new" },
      { key: "logSet", state: "upcoming", href: "/lt/sessions/new" },
    ]);
  });

  it("sends Log your first set to the running session", () => {
    expect(
      getOnboardingSteps("en", {
        buddyCount: 1,
        completedSessionCount: 0,
        activeSessionId: ACTIVE_SESSION_ID,
      }),
    ).toEqual([
      { key: "addBuddy", state: "done", href: "/en/buddies" },
      { key: "startSession", state: "done", href: "/en/sessions/new" },
      {
        key: "logSet",
        state: "next",
        href: `/en/sessions/${ACTIVE_SESSION_ID}`,
      },
    ]);
  });

  it("keeps the first step next when a solo session runs without buddies", () => {
    expect(
      getOnboardingSteps("en", {
        buddyCount: 0,
        completedSessionCount: 0,
        activeSessionId: ACTIVE_SESSION_ID,
      })?.map(({ state }) => state),
    ).toEqual(["next", "done", "upcoming"]);
  });

  it("has no steps once the user has completed a session", () => {
    expect(
      getOnboardingSteps("en", {
        buddyCount: 0,
        completedSessionCount: 1,
        activeSessionId: null,
      }),
    ).toBeNull();
  });
});
