import { describe, expect, it } from "vitest";

import { getNextSetDefaults, toWeightKg } from "./next-set-defaults";

import type { DisplayedSet, LastAttemptSet } from "./logging.types";

const createSet = (weightKg: string, reps: number): DisplayedSet => ({
  id: `set-${weightKg}-${reps}`,
  setNumber: 1,
  weightKg,
  reps,
  status: "saved",
  isNew: false,
  recordedBy: null,
  personalRecord: null,
});

// Last time: 60×8 · 60×8 · 57,5×7.
const LAST_TIME: readonly LastAttemptSet[] = [
  { setNumber: 1, weightKg: "60.00", reps: 8 },
  { setNumber: 2, weightKg: "60.00", reps: 8 },
  { setNumber: 3, weightKg: "57.50", reps: 7 },
];

describe("getNextSetDefaults", () => {
  it("starts at the last attempt's first set", () => {
    expect(getNextSetDefaults([], LAST_TIME)).toEqual({
      weightKg: 60,
      reps: 8,
    });
  });

  it("takes the last attempt's set N for set N, whatever this session's", () => {
    expect(getNextSetDefaults([createSet("65.00", 6)], LAST_TIME)).toEqual({
      weightKg: 60,
      reps: 8,
    });
    expect(
      getNextSetDefaults(
        [createSet("65.00", 6), createSet("62.50", 6)],
        LAST_TIME,
      ),
    ).toEqual({ weightKg: 57.5, reps: 7 });
  });

  it("repeats this session's previous set past the last attempt's sets", () => {
    const sets = [
      createSet("60.00", 8),
      createSet("60.00", 8),
      createSet("62.50", 6),
    ];
    expect(getNextSetDefaults(sets, LAST_TIME)).toEqual({
      weightKg: 62.5,
      reps: 6,
    });
  });

  it("repeats the participant's previous set without a last attempt", () => {
    expect(
      getNextSetDefaults([createSet("80.00", 8), createSet("82.50", 6)], []),
    ).toEqual({ weightKg: 82.5, reps: 6 });
  });

  it("has no weight and 10 reps without any history", () => {
    expect(getNextSetDefaults([], [])).toEqual({ weightKg: null, reps: 10 });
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
