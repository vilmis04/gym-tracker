import { useCallback } from "react";
import { useTranslations } from "use-intl";

import { useFormat } from "@/lib/i18n/format/use-format";
import type { MetricSet } from "@/lib/metrics/metrics.types";

/** A top set in words: "82.5 kg × 8", or "12 reps" with bodyweight. */
export function useTopSetText(): (
  topSet: MetricSet,
  isBodyweight: boolean,
) => string {
  const translateLogging = useTranslations("logging");
  const translateCount = useTranslations("counts");
  const format = useFormat();

  return useCallback(
    ({ weightKg, reps }, isBodyweight) =>
      isBodyweight
        ? translateCount("reps", { count: reps })
        : translateLogging("setValues", {
            weight: format.weight(Number(weightKg)),
            reps,
          }),
    [translateCount, translateLogging, format],
  );
}
