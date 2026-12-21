import { describe, expect, it } from "vitest";

import { getNextSetDefaults, toWeightKg } from "./next-set-defaults";

import type { DisplayedSet } from "./logging.types";

const createSet = (weightKg: string, reps: number): DisplayedSet => ({
  id: `set-${weightKg}-${reps}`,
  setNumber: 1,
  weightKg,
  reps,
  status: "saved",
  isNew: false,
});

describe("getNextSetDefaults", () => {
  it("repeats the participant's previous set in this session", () => {
    expect(
      getNextSetDefaults([createSet("80.00", 8), createSet("82.50", 6)]),
    ).toEqual({ weightKg: 82.5, reps: 6 });
  });

  it("has no weight and 10 reps without sets", () => {
    expect(getNextSetDefaults([])).toEqual({ weightKg: null, reps: 10 });
  });
});

describe("toWeightKg", () => {
  it.each([
    [82.5, "82.50"],
    [0, "0.00"],
    [999.75, "999.75"],
  ])("writes %s kg as %s", (weightKg, text) => {
    expect(toWeightKg(weightKg)).toBe(text);
  });
});
