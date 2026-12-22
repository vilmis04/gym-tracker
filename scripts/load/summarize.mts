import type { Measurement, MeasurementSummary } from "./load.types.mts";

/** Count, median, p95 and maximum of each kind, in the order first seen. */
export function summarizeMeasurements(
  measurements: readonly Measurement[],
): MeasurementSummary[] {
  const durationsByKind = Map.groupBy(measurements, ({ kind }) => kind);
  return [...durationsByKind].map(([kind, ofKind]) => {
    const durations = ofKind
      .map(({ durationMs }) => durationMs)
      .sort((a, b) => a - b);
    return {
      kind,
      count: durations.length,
      p50: getPercentile(durations, 50),
      p95: getPercentile(durations, 95),
      max: getPercentile(durations, 100),
    };
  });
}

// The nearest-rank percentile: a duration that was measured.
const getPercentile = (sortedDurations: readonly number[], percent: number) => {
  const rank = Math.ceil((sortedDurations.length * percent) / 100);
  return sortedDurations[Math.max(rank, 1) - 1] ?? 0;
};
