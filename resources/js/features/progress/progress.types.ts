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
