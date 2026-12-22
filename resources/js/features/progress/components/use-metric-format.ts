import { useMemo } from "react";
import { useTranslations } from "use-intl";

import { useFormat } from "@/lib/i18n/format/use-format";

import type { ProgressMetric } from "../progress.types";

/**
 * A metric's values in words, for the headline, the chart and the history:
 * "82.5 kg" or "34 reps", and a change in it, "+10 kg" or "-4 reps".
 */
export function useMetricFormat(metric: ProgressMetric) {
  const translate = useTranslations("progress");
  const translateCount = useTranslations("counts");
  const format = useFormat();
  const isCountedInReps = isRepsMetric(metric);

  return useMemo(() => {
    if (!isCountedInReps) {
      return { formatValue: format.weight, formatChange: format.signedWeight };
    }
    return {
      formatValue: (reps: number) => translateCount("reps", { count: reps }),
      formatChange: (reps: number) =>
        translate("repsChange", {
          change: format.signedCount(reps),
          count: Math.abs(reps),
        }),
    };
  }, [isCountedInReps, format, translate, translateCount]);
}

/** Counted in whole reps, not kilograms. */
export const isRepsMetric = (metric: ProgressMetric) =>
  metric === "total_reps" || metric === "max_reps";
