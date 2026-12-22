import { describe, expect, it } from "vitest";
import { z } from "zod";

import demoProgress from "@tests/fixtures/metrics/demo-progress.csv?raw";
import fixture from "@tests/fixtures/metrics/session-metrics.json";

import { findPersonalBest, findPersonalRecords } from "./personal-records";
import { findSessionRecords, summarizeSets } from "./session-metrics";

import type { MetricSet } from "./metrics.types";

// The same cases run through SQL in tests/feature/exercise_progress_test.go.
describe("session metrics shared with SQL", () => {
  const { cases } = fixtureSchema.parse(fixture);

  it.each(cases)("$name", ({ sessions }) => {
    const earlierSets: MetricSet[] = [];
    for (const session of sessions) {
      if (session.status === "cancelled") continue;
      const sets = session.sets.map(parseSet);
      expect(summarizeSets(sets)).toEqual(session.metrics);
      expect(findSessionRecords(sets, findPersonalBest(earlierSets))).toEqual(
        session.records,
      );
      earlierSets.push(...sets);
    }
  });
});

// demo-progress.csv is what SQL answered for the demo seed's six months
// (TestTheDemoSeedMatchesTheSharedProgress): one line per lifter, exercise
// and session, in the order they were done.
describe("the demo seed's progress", () => {
  const [header, ...lines] = demoProgress.trim().split("\n");
  const attempts = lines.map(parseDemoLine);

  it("is the same in TypeScript", () => {
    const earlierSets = new Map<string, MetricSet[]>();
    const written = attempts.map(({ lifter, exercise, sets }) => {
      const key = `${lifter} ${exercise}`;
      const earlier = earlierSets.get(key) ?? [];
      earlierSets.set(key, [...earlier, ...sets]);
      return writeDemoLine(lifter, exercise, sets, earlier);
    });
    expect(written).toHaveLength(lines.length);
    expect(written).toEqual(lines);
    expect(header).toBe(
      "lifter,exercise,sets,set_count,total_reps,max_reps,volume_kg,top_set,best_estimated_one_rep_max_kg,records",
    );
  });

  it("has a session record exactly where a set is one", () => {
    const earlierSets = new Map<string, MetricSet[]>();
    for (const { lifter, exercise, sets } of attempts) {
      const key = `${lifter} ${exercise}`;
      const earlier = earlierSets.get(key) ?? [];
      const previousBest = findPersonalBest(earlier);
      const hasSetRecord = findPersonalRecords(sets, previousBest).some(
        (kind) => kind !== null,
      );
      expect(findSessionRecords(sets, previousBest).length > 0).toBe(
        hasSetRecord,
      );
      earlierSets.set(key, [...earlier, ...sets]);
    }
  });
});

describe("without sets", () => {
  it("has no metrics and no records", () => {
    expect(summarizeSets([])).toBeNull();
    expect(
      findSessionRecords([], findPersonalBest([{ weightKg: "60", reps: 8 }])),
    ).toEqual([]);
  });
});

const fixtureSchema = z.object({
  cases: z.array(
    z.object({
      name: z.string(),
      sessions: z.array(
        z.object({
          status: z
            .enum(["planned", "completed", "cancelled"])
            .default("completed"),
          sets: z.array(z.string()),
          metrics: z
            .object({
              setCount: z.number(),
              totalReps: z.number(),
              maxReps: z.number(),
              volumeKg: z.string(),
              topSet: z.object({ weightKg: z.string(), reps: z.number() }),
              bestEstimatedOneRepMaxKg: z.string().nullable(),
              isBodyweight: z.boolean(),
            })
            .nullable(),
          records: z.array(z.string()),
        }),
      ),
    }),
  ),
});

// "62.5×8" → 62.5 kg × 8, as the fixtures write sets.
const parseSet = (written: string): MetricSet => {
  const [weightKg = "", reps = ""] = written.split("×");
  return { weightKg, reps: Number(reps) };
};

const parseDemoLine = (line: string) => {
  const [lifter = "", exercise = "", sets = ""] = line.split(",");
  return { lifter, exercise, sets: sets.split(" ").map(parseSet) };
};

const writeSet = ({ weightKg, reps }: MetricSet) => `${weightKg}×${reps}`;

const writeDemoLine = (
  lifter: string,
  exercise: string,
  sets: readonly MetricSet[],
  earlierSets: readonly MetricSet[],
): string => {
  const metrics = summarizeSets(sets);
  if (metrics === null) return "";
  return [
    lifter,
    exercise,
    sets.map(writeSet).join(" "),
    metrics.setCount,
    metrics.totalReps,
    metrics.maxReps,
    metrics.volumeKg,
    writeSet(metrics.topSet),
    metrics.bestEstimatedOneRepMaxKg ?? "",
    findSessionRecords(sets, findPersonalBest(earlierSets)).join(" "),
  ].join(",");
};
