import type { ExerciseSummary } from "@/features/exercises/exercises.types";
import type { SessionDetails } from "@/features/sessions/sessions.types";
import type {
  MetricSet,
  PersonalRecordKind,
  SessionMetrics,
} from "@/lib/metrics/metrics.types";

/**
 * What someone did at an exercise in one session (actions.ExerciseAttempt
 * in Go).
 */
export interface ExerciseAttempt extends SessionMetrics {
  sessionId: string;
  /** When the session started, else was scheduled (ISO 8601, UTC). */
  sessionDate: string;
  /** In the order they were logged. */
  sets: readonly MetricSet[];
  /** Which bests of all their earlier sessions it beat. */
  records: readonly PersonalRecordKind[];
  /** The reader may open the session (they were in it). */
  canOpenSession: boolean;
}

/**
 * How much each metric went up (or, negative, down) since the attempt
 * before (actions.MetricsChange in Go).
 */
export interface MetricsChange {
  topSetWeightKg: string;
  topSetReps: number;
  /** `null` when either attempt has none. */
  bestEstimatedOneRepMaxKg: string | null;
  volumeKg: string;
  totalReps: number;
  maxReps: number;
}

/** An exercise of a summary (actions.SessionSummaryExercise in Go). */
export interface SessionSummaryExercise extends ExerciseAttempt {
  sessionExerciseId: string;
  exercise: ExerciseSummary;
  note: string | null;
  /** Their latest earlier session with it; `null`, as `change`, the first time. */
  previousAttempt: ExerciseAttempt | null;
  change: MetricsChange | null;
}

export interface SessionTotals {
  exerciseCount: number;
  setCount: number;
  totalReps: number;
  volumeKg: string;
  /** How many of the exercises have a record. */
  recordCount: number;
}

/** What one participant did in a session (actions.SessionSummary in Go). */
export interface SessionSummary {
  userId: string;
  startedAt: string | null;
  completedAt: string | null;
  totals: SessionTotals;
  /** In the session's order, only those they logged sets of. */
  exercises: readonly SessionSummaryExercise[];
}

export interface SessionSummaryPageProps {
  session: SessionDetails;
  summary: SessionSummary;
}

export interface SessionSummaryTotalsProps {
  summary: SessionSummary;
  /** A cancelled session never completed: it has no duration. */
  isCancelled: boolean;
}

export interface SummaryExerciseProps {
  exercise: SessionSummaryExercise;
}

export interface TopSetChangeProps {
  change: MetricsChange;
}

/**
 * What an exercise's progress is measured by (E09-T03): the server's numbers
 * of a session. `max_reps` only for exercises done with bodyweight.
 */
export type ProgressMetric =
  "top_weight" | "estimated_one_rep_max" | "volume" | "total_reps" | "max_reps";

export type ProgressRange = "1m" | "3m" | "6m" | "1y" | "all";

export interface ProgressSelection {
  /** `null` = the exercise's default. */
  metric: ProgressMetric | null;
  range: ProgressRange;
}

export interface FilterByRangeInput {
  /** Oldest first. */
  attempts: readonly ExerciseAttempt[];
  range: ProgressRange;
  now: Date;
  /** The reader's, whose days the range counts. */
  timeZone: string;
}

export interface BuildExerciseProgressInput extends FilterByRangeInput {
  metric: ProgressMetric;
}

/** A session on the chart. */
export interface ProgressPoint {
  attempt: ExerciseAttempt;
  /** The session's date in epoch milliseconds, the chart's x. */
  time: number;
  /** The metric: kilograms or reps. */
  value: number;
  isRecord: boolean;
}

export interface ProgressChange {
  from: number;
  to: number;
  /** When the first of the points was, in epoch milliseconds. */
  since: number;
  /** Signed. */
  difference: number;
  /** `difference` as a share of `from`; `null` when that is 0. */
  ratio: number | null;
}

export interface ExerciseProgress {
  /** Every session in the range, oldest first. */
  attempts: readonly ExerciseAttempt[];
  /** Those of them that have the metric. */
  points: readonly ProgressPoint[];
  /** `null` without a point. */
  best: number | null;
  /** `null` with fewer than two points. */
  change: ProgressChange | null;
}

export interface ExerciseProgressPageProps {
  exercise: ExerciseSummary;
  /** Every exercise the reader has logged, the last done first. */
  loggedExercises: readonly ExerciseSummary[];
  /** Their whole history with it, oldest first. */
  attempts: readonly ExerciseAttempt[];
}

export interface ExerciseSwitcherProps {
  exercise: ExerciseSummary;
  loggedExercises: readonly ExerciseSummary[];
  onSelect: (exerciseId: string) => void;
}

export interface RangeMenuProps {
  range: ProgressRange;
  onSelect: (range: ProgressRange) => void;
  /** An icon in the page header, or a pill that says the range. */
  variant: "icon" | "pill";
  className?: string;
}

export interface MetricButtonsProps {
  metrics: readonly ProgressMetric[];
  selected: ProgressMetric;
  onSelect: (metric: ProgressMetric) => void;
}

export interface ProgressHeadlineProps {
  metric: ProgressMetric;
  range: ProgressRange;
  best: number;
  change: ProgressChange | null;
}

export interface ProgressChartProps {
  metric: ProgressMetric;
  range: ProgressRange;
  /** At least two. */
  points: readonly ProgressPoint[];
  change: ProgressChange;
}

export interface ProgressChartEmptyProps {
  /** The whole history, whatever the range. */
  attempts: readonly ExerciseAttempt[];
  /** How many sessions the range has. */
  countInRange: number;
  metric: ProgressMetric;
  onShowAll: () => void;
}

export interface ProgressHistoryProps {
  /** Oldest first, as the chart has them; the list starts with the latest. */
  attempts: readonly ExerciseAttempt[];
  metric: ProgressMetric;
}

export interface ProgressHistoryRowProps {
  attempt: ExerciseAttempt;
  metric: ProgressMetric;
}
