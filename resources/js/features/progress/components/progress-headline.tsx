import { useTranslations } from "use-intl";

import { useFormat } from "@/lib/i18n/format/use-format";
import { cn } from "@/lib/utils/cn";

import { METRIC_MESSAGE_KEYS } from "./progress-messages";
import { useMetricFormat } from "./use-metric-format";

import type {
  ProgressChange,
  ProgressHeadlineProps,
  ProgressRange,
} from "../progress.types";

/**
 * The range's best in large type (E09-T03), then how the metric went from
 * the range's first session to its last: "+10 kg · +14% in 3 months".
 * Without a percent when it started at 0, and no second line after a single
 * session.
 */
export function ProgressHeadline({
  metric,
  range,
  best,
  change,
}: ProgressHeadlineProps) {
  const translate = useTranslations("progress");
  const { formatValue } = useMetricFormat(metric);

  return (
    <div className="flex flex-col gap-1">
      <p className="text-sm text-muted-foreground">
        {translate("metricBest", {
          metric: translate(METRIC_MESSAGE_KEYS[metric]),
        })}
      </p>
      <p className="text-4xl font-semibold tracking-tight">
        {formatValue(best)}
      </p>
      {change !== null && (
        <HeadlineChange metric={metric} range={range} change={change} />
      )}
    </div>
  );
}

const HeadlineChange = ({
  metric,
  range,
  change: { difference, ratio, since },
}: Pick<ProgressHeadlineProps, "metric" | "range"> & {
  change: ProgressChange;
}) => {
  const translate = useTranslations("progress");
  const format = useFormat();
  const { formatChange } = useMetricFormat(metric);
  const period =
    range === "all"
      ? translate("changeSince", { date: format.recentDate(since) })
      : translate(CHANGE_PERIOD_MESSAGE_KEYS[range]);
  const parts =
    difference === 0
      ? [translate("changeNone")]
      : [
          formatChange(difference),
          ...(ratio === null ? [] : [format.signedPercent(ratio)]),
        ];

  return (
    <p className={cn("text-sm font-medium", getChangeClassName(difference))}>
      {`${parts.join(" · ")} ${period}`}
    </p>
  );
};

const CHANGE_PERIOD_MESSAGE_KEYS = {
  "1m": "changeIn1m",
  "3m": "changeIn3m",
  "6m": "changeIn6m",
  "1y": "changeIn1y",
} as const satisfies Record<Exclude<ProgressRange, "all">, string>;

const getChangeClassName = (difference: number) => {
  if (difference === 0) return "text-muted-foreground";
  return difference > 0 ? "text-primary" : "text-destructive";
};
