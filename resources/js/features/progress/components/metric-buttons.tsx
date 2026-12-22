import { useTranslations } from "use-intl";

import { METRIC_MESSAGE_KEYS } from "./progress-messages";
import { getProgressPillClassName } from "./progress-pill";

import type { MetricButtonsProps } from "../progress.types";

/** Which metric the page shows: two columns on phones, a row on desktop. */
export function MetricButtons({
  metrics,
  selected,
  onSelect,
}: MetricButtonsProps) {
  const translate = useTranslations("progress");

  return (
    <div
      role="group"
      aria-label={translate("metricLabel")}
      className="grid grid-cols-2 gap-2 lg:flex"
    >
      {metrics.map((metric) => (
        <button
          key={metric}
          type="button"
          aria-pressed={metric === selected}
          onClick={() => onSelect(metric)}
          className={getProgressPillClassName({
            isSelected: metric === selected,
          })}
        >
          {translate(METRIC_MESSAGE_KEYS[metric])}
        </button>
      ))}
    </div>
  );
}
