import type { FormatPresets } from "@/lib/i18n/format/format.types";

import type { SetValues } from "./logging.types";

/**
 * Sets as lifters write them, weight × reps in order: "60×8, 60×8, 57,5×7"
 * (lt) / "60×8, 60×8, 57.5×7" (en). Weights have up to 2 decimals and no
 * grouping, so a comma only ever separates sets in English.
 */
export function formatSetList(
  sets: readonly SetValues[],
  format: Pick<FormatPresets, "weightValue">,
): string {
  return sets
    .map(
      ({ weightKg, reps }) => `${format.weightValue(Number(weightKg))}×${reps}`,
    )
    .join(", ");
}
