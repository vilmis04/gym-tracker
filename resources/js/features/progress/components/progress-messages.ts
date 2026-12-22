import type {
  ExerciseSort,
  ProgressMetric,
  ProgressRange,
} from "../progress.types";

/** `progress.*` message keys of the metrics: "Top weight", "Volume", … */
export const METRIC_MESSAGE_KEYS = {
  top_weight: "metricTopWeight",
  estimated_one_rep_max: "metricEstimatedOneRepMax",
  volume: "metricVolume",
  total_reps: "metricTotalReps",
  max_reps: "metricMaxReps",
} as const satisfies Record<ProgressMetric, `metric${string}`>;

/** `progress.*` message keys of the ranges: "Last 3 months", "All time", … */
export const RANGE_MESSAGE_KEYS = {
  "1m": "range1m",
  "3m": "range3m",
  "6m": "range6m",
  "1y": "range1y",
  all: "rangeAll",
} as const satisfies Record<ProgressRange, `range${string}`>;

/** `progress.*` message keys of the overview's orders: "Last done", … */
export const SORT_MESSAGE_KEYS = {
  last_done: "sortLastDone",
  most_improved: "sortMostImproved",
  name: "sortName",
} as const satisfies Record<ExerciseSort, `sort${string}`>;
