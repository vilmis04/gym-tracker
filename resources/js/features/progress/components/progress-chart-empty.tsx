import { ChartLine } from "lucide-react";
import { useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

import { getMetricValue } from "../exercise-progress";

import type { ProgressChartEmptyProps } from "../progress.types";

/**
 * In the chart's place while the range has fewer than two points: a line
 * needs two. It says what would help: another session, a longer range
 * (offered only when that has a chart), or sets an estimated 1RM can be
 * computed from.
 */
export function ProgressChartEmpty({
  attempts,
  countInRange,
  metric,
  onShowAll,
}: ProgressChartEmptyProps) {
  const translate = useTranslations("progress");
  const hasChartOfAllTime =
    attempts.filter((attempt) => getMetricValue(attempt, metric) !== null)
      .length > 1;

  const getMessage = () => {
    if (attempts.length === 1) return translate("emptyLogAgain");
    // Enough sessions, so it is the estimates that are missing.
    if (countInRange > 1 || !hasChartOfAllTime) {
      return translate("emptyEstimate");
    }
    return translate(countInRange === 0 ? "emptyRangeNone" : "emptyRangeOne");
  };

  return (
    <EmptyState
      icon={<ChartLine aria-hidden="true" size={20} strokeWidth={1.5} />}
      message={getMessage()}
      action={
        hasChartOfAllTime && (
          <Button variant="secondary" onClick={onShowAll}>
            {translate("showAllTime")}
          </Button>
        )
      }
    />
  );
}
