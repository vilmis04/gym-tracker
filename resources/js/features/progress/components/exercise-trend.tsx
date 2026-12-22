import { ArrowDown, ArrowUp, Equal } from "lucide-react";
import { useTranslations } from "use-intl";

import { useFormat } from "@/lib/i18n/format/use-format";
import { cn } from "@/lib/utils/cn";

import { useMetricFormat } from "./use-metric-format";

import type { ExerciseTrendProps } from "../progress.types";

/**
 * How an exercise changed over its last sessions (E09-T05): "↑ +14%", in
 * percent because **Most improved** sorts by it; in kilograms when it began
 * at 0. Nothing after a single session.
 */
export function ExerciseTrend({
  trend,
  sessionCount,
  isBodyweight,
}: ExerciseTrendProps) {
  const translate = useTranslations("progress");
  const format = useFormat();
  const { formatChange } = useMetricFormat(
    isBodyweight ? "max_reps" : "top_weight",
  );

  if (trend === null) return null;

  const { difference, ratio } = trend;
  const direction = Math.sign(difference);
  const { Arrow, messageKey, className } =
    TREND_LOOKS.find((look) => look.direction === direction) ?? SAME_LOOK;
  const change =
    ratio === null ? formatChange(difference) : format.signedPercent(ratio);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-sm font-medium whitespace-nowrap tabular-nums",
        className,
      )}
    >
      <Arrow aria-hidden="true" size={16} strokeWidth={1.75} />
      <span aria-hidden="true">
        {direction === 0 ? translate("noChange") : change}
      </span>
      <span className="sr-only">
        {translate(messageKey, { change, count: sessionCount })}
      </span>
    </span>
  );
}

const SAME_LOOK = {
  direction: 0,
  Arrow: Equal,
  messageKey: "trendSame",
  className: "text-muted-foreground",
} as const;

const TREND_LOOKS = [
  {
    direction: 1,
    Arrow: ArrowUp,
    messageKey: "trendUp",
    className: "text-primary",
  },
  {
    direction: -1,
    Arrow: ArrowDown,
    messageKey: "trendDown",
    className: "text-destructive",
  },
] as const;
