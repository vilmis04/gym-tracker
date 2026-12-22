import { describe, expect, it } from "vitest";
import { z } from "zod";

import fixture from "@tests/fixtures/metrics/personal-records.json";

import { estimateOneRepMaxHundredths } from "./estimate-one-rep-max";
import { fromHundredths } from "./hundredths";
import { findPersonalBest, findPersonalRecords } from "./personal-records";

import type { MetricSet } from "./metrics.types";

// The same cases run through SQL in tests/feature/personal_records_test.go.
describe("metrics shared with SQL", () => {
  const cases = fixtureSchema.parse(fixture);

  it.each(cases.estimatedOneRepMax)(
    "estimates the one-rep max of $set",
    ({ set, expectedKg }) => {
      const hundredths = estimateOneRepMaxHundredths(parseSet(set));
      expect(hundredths === null ? null : fromHundredths(hundredths)).toBe(
        expectedKg,
      );
    },
  );

  it.each(cases.personalRecords)(
    "$name",
    ({ earlierSessions, sets, previousBest, records }) => {
      expect(findPersonalBest(earlierSessions.flat().map(parseSet))).toEqual(
        previousBest,
      );
      expect(findPersonalRecords(sets.map(parseSet), previousBest)).toEqual(
        records,
      );
    },
  );
});

describe("findPersonalRecords", () => {
  it("compares weights by value, not by how they are written", () => {
    const best = {
      heaviestWeightKg: "62.50",
      bestEstimatedOneRepMaxKg: null,
      mostBodyweightReps: null,
    };
    expect(
      findPersonalRecords(
        [
          { weightKg: "62.5", reps: 3 },
          { weightKg: "62.75", reps: 1 },
        ],
        best,
      ),
    ).toEqual([null, "weight"]);
  });
});

const recordKindSchema = z.enum(["weight", "estimated_one_rep_max", "reps"]);

const fixtureSchema = z.object({
  estimatedOneRepMax: z.array(
    z.object({ set: z.string(), expectedKg: z.string().nullable() }),
  ),
  personalRecords: z.array(
    z.object({
      name: z.string(),
      earlierSessions: z.array(z.array(z.string())),
      sets: z.array(z.string()),
      previousBest: z
        .object({
          heaviestWeightKg: z.string(),
          bestEstimatedOneRepMaxKg: z.string().nullable(),
          mostBodyweightReps: z.number().nullable(),
        })
        .nullable(),
      records: z.array(recordKindSchema.nullable()),
    }),
  ),
});

// "62.5×8" → 62.5 kg × 8, as the fixture writes sets.
const parseSet = (written: string): MetricSet => {
  const [weightKg = "", reps = ""] = written.split("×");
  return { weightKg, reps: Number(reps) };
};
