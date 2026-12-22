import type {
  ExerciseSummary,
  TagOption,
} from "@/features/exercises/exercises.types";
import type {
  ActiveSession,
  SessionDetails,
  SessionHistoryPage,
  SessionStatus,
} from "@/features/sessions/sessions.types";
import type {
  MetricSet,
  PersonalRecordKind,
  SessionMetrics,
} from "@/lib/metrics/metrics.types";
import type { TagSlug } from "@/lib/tags/tag-slug";

import type { Ref } from "react";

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

/** How a value changed from an earlier one. */
export interface ValueChange {
  /** Signed. */
  difference: number;
  /** `difference` as a share of the earlier value; `null` when that is 0. */
  ratio: number | null;
}

export interface ProgressChange extends ValueChange {
  from: number;
  to: number;
  /** When the first of the points was, in epoch milliseconds. */
  since: number;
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

/** Training at a glance (actions.TrainingOverview in Go, E09-T05). */
export interface TrainingOverview {
  sessionsThisMonth: number;
  /** Weeks in a row with a session. */
  weeklyStreak: number;
  recordsThisMonth: number;
  /** Of the exercises the tag filter leaves. */
  volumeThisMonthKg: string;
  calendar: ActivityCalendar;
}

/** The last 12 months in whole weeks. Days are "2026-12-17". */
export interface ActivityCalendar {
  /** A Monday. */
  firstDay: string;
  today: string;
  /** Only those with a session, oldest first. */
  days: readonly ActivityDay[];
}

export interface ActivityDay {
  date: string;
  /** Of the exercises the tag filter leaves. */
  volumeKg: string;
  /** Has such an exercise; always without a filter. */
  isMatch: boolean;
  /** At least one. */
  sessions: readonly ActivitySession[];
}

export interface ActivitySession extends ActiveSession {
  status: SessionStatus;
  startedAt: string | null;
}

/**
 * How much a day's volume is: 0 = no session, 4 = the most; `unmatched` = a
 * session, but nothing the tag filter leaves.
 */
export type ActivityLevel = 0 | 1 | 2 | 3 | 4 | "unmatched";

/** A square of the heatmap. */
export interface HeatmapDay {
  date: string;
  /** `null` without a session. */
  activity: ActivityDay | null;
  level: ActivityLevel;
}

/** A column of the heatmap, from Monday; the current week ends today. */
export interface HeatmapWeek {
  /** Its Monday. */
  date: string;
  /** Whether the month's name stands above it. */
  isMonthStart: boolean;
  days: readonly HeatmapDay[];
}

export interface TrainingNumbersProps {
  overview: TrainingOverview;
}

export interface ActivityHeatmapProps {
  calendar: ActivityCalendar;
  /** The volumes are only of the exercises a tag filter leaves. */
  isFiltered?: boolean;
}

export interface HeatmapWeeksProps {
  weeks: readonly HeatmapWeek[];
  /** The training day the Tab key stops at. */
  tabStop: string | undefined;
  isFiltered: boolean;
}

export interface HeatmapDayMarkProps {
  day: HeatmapDay;
  isTabStop: boolean;
  isFiltered: boolean;
}

/** The square the tooltip describes. */
export interface HeatmapTooltip {
  day: HeatmapDay;
  /** Where the square's top center is in the heatmap, in pixels. */
  left: number;
  top: number;
}

/** A logged exercise on the overview (actions.ExerciseOverview in Go). */
export interface ExerciseOverview extends ExerciseSummary {
  lastDoneAt: string;
  /** Only ever done at 0 kg: measured in reps. */
  isBodyweight: boolean;
  /** Of the last 8 sessions at most, oldest first; at least one. */
  recentTopSets: readonly MetricSet[];
}

export type ProgressOverviewTab = "exercises" | "sessions";

export type ExerciseSort = "last_done" | "most_improved" | "name";

/** What the overview's URL says. */
export interface ProgressOverviewSelection {
  tab: ProgressOverviewTab;
  sort: ExerciseSort;
  /** An exercise needs any of them; none = every exercise. */
  tags: readonly TagSlug[];
}

export interface ProgressOverviewPageProps {
  /** Every tag, for its label. */
  tags: readonly TagOption[];
  /** `null` while no session counts. */
  trainingOverview: TrainingOverview | null;
  /** Every exercise the reader has logged, the last done first. */
  exercises: readonly ExerciseOverview[];
  /** The sessions the overview counts and the tags leave, newest first, 20 per page. */
  sessions: SessionHistoryPage;
}

/** A tag the overview's filter offers. */
export interface TagChoice {
  slug: TagSlug;
  label: string;
}

export interface ListTagChoicesInput {
  tags: readonly TagOption[];
  exercises: readonly ExerciseOverview[];
  selected: readonly TagSlug[];
}

export interface TagFilterProps {
  choices: readonly TagChoice[];
  selected: readonly TagSlug[];
  onChange: (tags: readonly TagSlug[]) => void;
  ref: Ref<HTMLDivElement>;
}

export interface TagFilterSummaryProps {
  /** Of the chosen tags; empty without a filter. */
  tagLabels: readonly string[];
  /** Those the filter leaves. */
  exercises: readonly ExerciseOverview[];
  /** `null` while no session counts. */
  volumeThisMonthKg: string | null;
  /** The volume is still of the tags chosen before. */
  isLoading: boolean;
  onClear: () => void;
}

export interface ExerciseSortMenuProps {
  sort: ExerciseSort;
  onSelect: (sort: ExerciseSort) => void;
}

export interface ExerciseOverviewListProps {
  exercises: readonly ExerciseOverview[];
  sort: ExerciseSort;
}

export interface ExerciseOverviewRowProps {
  exercise: ExerciseOverview;
}

export interface ExerciseTrendProps {
  /** `null` after a single session. */
  trend: ValueChange | null;
  /** How many sessions it covers. */
  sessionCount: number;
  isBodyweight: boolean;
}

export interface SparklineProps {
  /** Evenly spaced, oldest first; at least one. */
  values: readonly number[];
  className?: string;
}
