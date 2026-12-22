/** A set as the metrics read it: a logged set or a last attempt's. */
export interface MetricSet {
  /** Decimal string with up to two decimals, e.g. "62.50". */
  weightKg: string;
  reps: number;
}

/**
 * What someone lifted best at an exercise (actions.PersonalBest in Go):
 * the heaviest weight at one rep or more ("0.00" when only done with
 * their bodyweight), the best estimated one-rep max of a weighted set and
 * the most reps of a set at 0 kg (`null` without one).
 */
export interface PersonalBest {
  heaviestWeightKg: string;
  bestEstimatedOneRepMaxKg: string | null;
  mostBodyweightReps: number | null;
}

/** Which record a set beat; weight goes before the estimated one-rep max. */
export type PersonalRecordKind = "weight" | "estimated_one_rep_max" | "reps";

/**
 * The metrics of someone's sets of one exercise in one session
 * (actions.SessionMetrics in Go).
 */
export interface SessionMetrics {
  setCount: number;
  totalReps: number;
  /** The most reps of any of the sets, whatever its weight. */
  maxReps: number;
  /** Σ weight × reps, so sets at 0 kg add nothing. */
  volumeKg: string;
  /** The heaviest set; of equally heavy ones, the one with most reps. */
  topSet: MetricSet;
  /** `null` when every set had over 12 reps or no weight. */
  bestEstimatedOneRepMaxKg: string | null;
  /** Every set was at 0 kg, so only the reps say anything. */
  isBodyweight: boolean;
}
