import { useTranslations } from "use-intl";

import { useSessionDuration } from "@/features/sessions/components/use-session-duration";
import { useFormat } from "@/lib/i18n/format/use-format";
import { cn } from "@/lib/utils/cn";

import type { SessionSummaryTotalsProps } from "../progress.types";

/**
 * The totals of a session's summary (E09-T02), one block: duration and
 * volume over exercises, sets and PRs on phones, all in a row from 640 px.
 * The duration of a session that is still active follows the clock.
 */
export function SessionSummaryTotals({
  summary: { startedAt, completedAt, totals },
  isCancelled,
}: SessionSummaryTotalsProps) {
  const translate = useTranslations("progress");
  const format = useFormat();
  const duration = useSessionDuration({ startedAt, completedAt });
  const hasDuration =
    startedAt !== null && (completedAt !== null || !isCancelled);
  const items = [
    {
      label: translate("duration"),
      value: hasDuration ? duration : "—",
      isWide: true,
    },
    {
      label: translate("volume"),
      value: format.weight(Number(totals.volumeKg)),
      isWide: true,
    },
    { label: translate("exercises"), value: totals.exerciseCount },
    { label: translate("sets"), value: totals.setCount },
    { label: translate("records"), value: totals.recordCount },
  ];

  return (
    <section aria-label={translate("totals")}>
      <dl className="grid grid-cols-6 gap-x-3 gap-y-4 rounded-2xl bg-card p-5 text-card-foreground sm:grid-cols-5">
        {items.map(({ label, value, isWide }) => (
          <div
            key={label}
            className={cn(
              "flex min-w-0 flex-col gap-0.5 sm:col-span-1",
              isWide === true ? "col-span-3" : "col-span-2",
            )}
          >
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-lg font-semibold break-words tabular-nums">
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
