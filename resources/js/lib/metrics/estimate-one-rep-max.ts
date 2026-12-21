import { toHundredths } from "./hundredths";

import type { MetricSet } from "./metrics.types";

/**
 * The estimated one-rep max (Epley, E09-T01) in hundredths of a kilogram:
 * w × (1 + reps / 30) for 2..12 reps, w itself for one rep, none above 12
 * reps (the formula stops being useful there). Rounded as SQL's
 * `estimated_one_rep_max` rounds it, so both agree to the last digit.
 * Integer arithmetic so that halves round as Postgres rounds numerics (away
 * from zero): a float product like 0.05 × 33 / 30 could land just below .5.
 */
export const estimateOneRepMaxHundredths = ({
  weightKg,
  reps,
}: MetricSet): number | null => {
  const weightHundredths = toHundredths(weightKg);
  if (reps === 1) return weightHundredths;
  if (reps < 1 || reps > MAX_ESTIMATED_REPS) return null;
  return Math.round((weightHundredths * (30 + reps)) / 30);
};

const MAX_ESTIMATED_REPS = 12;
