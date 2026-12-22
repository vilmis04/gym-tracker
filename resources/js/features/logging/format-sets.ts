import type { FormatPresets } from "@/lib/i18n/format/format.types";

import type { SetSummaryOptions, SetValues } from "./logging.types";

/**
 * Sets as lifters write them, weight × reps in order: "60×8, 60×8, 57,5×7"
 * (lt) / "60×8, 60×8, 57.5×7" (en). Weights have up to 2 decimals and no
 * grouping, so a comma only ever separates sets in English. The session's
 * "Last time" line separates them with " · " (E08-T05).
 */
export function formatSetList(
  sets: readonly SetValues[],
  format: Pick<FormatPresets, "weightValue">,
  separator = ", ",
): string {
  return sets
    .map(
      ({ weightKg, reps }) => `${format.weightValue(Number(weightKg))}×${reps}`,
    )
    .join(separator);
}

/**
 * The collapsed card's one line about a participant's sets (E08-T04):
 * "4 × 8 · 82.5 kg" / "4 × 8 · 82,5 kg", "Not started" without sets.
 *
 * - Count: every set.
 * - Reps: the one value when all sets have it, else the range "6–8".
 * - Weight: the heaviest set's (the result lifters quote); left out when
 *   every set is 0 kg (bodyweight): "3 × 12".
 */
export function formatSetSummary(
  sets: readonly SetValues[],
  { format, translate }: SetSummaryOptions,
): string {
  if (sets.length === 0) return translate("notStarted");
  const reps = formatRepRange(sets);
  const heaviestKg = Math.max(...sets.map(({ weightKg }) => Number(weightKg)));
  if (heaviestKg === 0) {
    return translate("setSummaryBodyweight", { count: sets.length, reps });
  }
  return translate("setSummary", {
    count: sets.length,
    reps,
    weight: format.weight(heaviestKg),
  });
}

/**
 * The desktop exercise list's short summary (E08-T04): "4 × 8", "3 × 6–8"
 * (the rules of `formatSetSummary` without the weight); `null` without sets.
 */
export function formatSetCount(sets: readonly SetValues[]): string | null {
  if (sets.length === 0) return null;
  return `${sets.length} × ${formatRepRange(sets)}`;
}

const formatRepRange = (sets: readonly SetValues[]) => {
  const repCounts = sets.map(({ reps }) => reps);
  const fewestReps = Math.min(...repCounts);
  const mostReps = Math.max(...repCounts);
  return fewestReps === mostReps
    ? String(fewestReps)
    : `${fewestReps}–${mostReps}`;
};
