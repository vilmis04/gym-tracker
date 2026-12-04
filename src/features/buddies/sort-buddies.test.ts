import { describe, expect, it } from "vitest";

import { sortBuddies } from "./sort-buddies";

import type { Buddy } from "./buddies.types";

const createBuddy = (
  displayName: string,
  lastTrainedTogetherAt: string | null = null,
  connectionId = displayName,
): Buddy => ({
  connectionId,
  user: { id: `user_${displayName}`, displayName, avatarUrl: null },
  buddiesSince: "2026-11-01T10:00:00Z",
  lastTrainedTogetherAt,
});

const getNames = (buddies: readonly Buddy[]) =>
  buddies.map(({ user }) => user.displayName);

describe("sortBuddies", () => {
  it("puts the most recent shared session first and never-trained buddies last", () => {
    const buddies = [
      createBuddy("Ada"),
      createBuddy("Bea", "2026-11-20T10:00:00Z"),
      createBuddy("Cid", "2026-12-01T10:00:00Z"),
      createBuddy("Dan"),
    ];

    expect(getNames(sortBuddies(buddies, new Intl.Collator("en")))).toEqual([
      "Cid",
      "Bea",
      "Ada",
      "Dan",
    ]);
  });

  it("orders ties by name in the user's language, then by connection", () => {
    const buddies = [
      createBuddy("Žydrūnas"),
      createBuddy("Česlovas"),
      createBuddy("Dovilė"),
      createBuddy("Cezaris"),
      createBuddy("Ona", null, "b"),
      createBuddy("Ona", null, "a"),
    ];

    const sorted = sortBuddies(buddies, new Intl.Collator("lt"));

    // Lithuanian: C < Č < D … < Z < Ž.
    expect(getNames(sorted)).toEqual([
      "Cezaris",
      "Česlovas",
      "Dovilė",
      "Ona",
      "Ona",
      "Žydrūnas",
    ]);
    expect(sorted[3]?.connectionId).toBe("a");
  });

  it("doesn't change the given list", () => {
    const buddies = [createBuddy("Ona"), createBuddy("Ada")];

    sortBuddies(buddies, new Intl.Collator("en"));

    expect(getNames(buddies)).toEqual(["Ona", "Ada"]);
  });
});
