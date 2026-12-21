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
