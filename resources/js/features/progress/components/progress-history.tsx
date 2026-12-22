import { Link } from "@inertiajs/react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "use-intl";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { formatSetList } from "@/features/logging/format-sets";
import { getSessionSummaryPath } from "@/features/sessions/session-paths";
import { useFormat } from "@/lib/i18n/format/use-format";
import { cn } from "@/lib/utils/cn";

import { getMetricValue, isMetricRecord } from "../exercise-progress";
import { useMetricFormat } from "./use-metric-format";

import type {
  ProgressHistoryProps,
  ProgressHistoryRowProps,
} from "../progress.types";

/**
 * The range's sessions (E09-T03), the latest first and 10 at a time: the
 * chart's table, so each row has the metric's value besides its sets.
 */
export function ProgressHistory({ attempts, metric }: ProgressHistoryProps) {
  const translate = useTranslations("progress");
  const headingId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const [shownCount, setShownCount] = useState(PAGE_SIZE);
  const latestFirst = useMemo(() => attempts.toReversed(), [attempts]);

  // The first of the rows just added, as Show more may be gone.
  useEffect(() => {
    if (shownCount === PAGE_SIZE) return;
    const firstAddedRow = listRef.current?.children[shownCount - PAGE_SIZE];
    if (firstAddedRow instanceof HTMLElement) firstAddedRow.focus();
  }, [shownCount]);

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h2 id={headingId} className="text-sm font-medium text-muted-foreground">
        {translate("progressHistory")}
      </h2>
      <ul ref={listRef} aria-labelledby={headingId}>
        {latestFirst.slice(0, shownCount).map((attempt) => (
          <ProgressHistoryRow
            key={attempt.sessionId}
            attempt={attempt}
            metric={metric}
          />
        ))}
      </ul>
      {shownCount < latestFirst.length && (
        <Button
          variant="secondary"
          onClick={() => setShownCount(shownCount + PAGE_SIZE)}
          className="mt-2 self-center"
        >
          {translate("showMore")}
        </Button>
      )}
    </section>
  );
}

const PAGE_SIZE = 10;

/**
 * The date, the sets and, at the end, the metric's value: for Top weight the
 * top set itself, else the top set goes under the sets.
 */
const ProgressHistoryRow = ({ attempt, metric }: ProgressHistoryRowProps) => {
  const translate = useTranslations("progress");
  const translateLogging = useTranslations("logging");
  const translateCount = useTranslations("counts");
  const format = useFormat();
  const { formatValue } = useMetricFormat(metric);
  const locale = useLocale();
  const { sessionId, sessionDate, sets, topSet, isBodyweight, canOpenSession } =
    attempt;
  const value = getMetricValue(attempt, metric);
  const topSetText = isBodyweight
    ? translateCount("reps", { count: topSet.reps })
    : translateLogging("setValues", {
        weight: format.weight(Number(topSet.weightKg)),
        reps: topSet.reps,
      });
  const isTopSetTheValue = metric === "top_weight" || metric === "max_reps";

  const content = (
    <>
      <span className="flex items-center gap-2 text-sm text-muted-foreground">
        {format.recentDate(new Date(sessionDate))}
        {isMetricRecord(attempt, metric) && (
          <>
            <Badge variant="warning-soft" aria-hidden="true">
              {translateLogging("personalRecordBadge")}
            </Badge>
            <span className="sr-only">
              {`, ${translateLogging("personalRecordLabel")}`}
            </span>
          </>
        )}
      </span>
      <span className="sr-only">, </span>
      <span className="col-start-1 flex min-w-0 flex-col gap-0.5 break-words tabular-nums lg:col-start-2">
        {formatSetList(sets, format)}
        {!isTopSetTheValue && (
          <span className="text-sm text-muted-foreground">
            <span className="sr-only">, </span>
            {translate("topSetValue", { set: topSetText })}
          </span>
        )}
      </span>
      <span className="sr-only">, </span>
      <span className="col-start-2 row-span-2 row-start-1 self-center text-right font-semibold whitespace-nowrap tabular-nums lg:col-start-3 lg:row-span-1">
        {isTopSetTheValue ? (
          <>
            <span className="sr-only">{translate("topSet")} </span>
            {topSetText}
          </>
        ) : (
          getValueText(value, formatValue)
        )}
      </span>
    </>
  );

  return (
    <li
      tabIndex={-1}
      className="border-b border-border outline-none last:border-b-0"
    >
      {canOpenSession ? (
        <Link
          href={getSessionSummaryPath(locale, sessionId)}
          className={cn(
            ROW_CLASS_NAME,
            "rounded-sm hover:bg-surface/60",
            FOCUS_RING_CLASS_NAME,
          )}
        >
          {content}
        </Link>
      ) : (
        <div className={ROW_CLASS_NAME}>{content}</div>
      )}
    </li>
  );
};

const getValueText = (
  value: number | null,
  formatValue: (value: number) => string,
) => (value === null ? "—" : formatValue(value));

const ROW_CLASS_NAME =
  "grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 py-3 text-base lg:grid-cols-[12rem_minmax(0,1fr)_auto]";
