import { Link, router, usePage } from "@inertiajs/react";
import { ChartLine } from "lucide-react";
import { useMemo, useRef } from "react";
import { useLocale, useNow, useTranslations } from "use-intl";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { PageHeader } from "@/components/common/page/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { getExercisePath } from "@/features/exercises/library-url";
import { ExerciseSwitcher } from "@/features/progress/components/exercise-switcher";
import { MetricButtons } from "@/features/progress/components/metric-buttons";
import { ProgressChart } from "@/features/progress/components/progress-chart";
import { ProgressChartEmpty } from "@/features/progress/components/progress-chart-empty";
import { ProgressHeadline } from "@/features/progress/components/progress-headline";
import { ProgressHistory } from "@/features/progress/components/progress-history";
import { RangeMenu } from "@/features/progress/components/range-menu";
import {
  buildExerciseProgress,
  getProgressMetrics,
} from "@/features/progress/exercise-progress";
import {
  getExerciseProgressPath,
  parseProgressSelection,
} from "@/features/progress/progress-paths";
import type {
  ExerciseProgressPageProps,
  ProgressSelection,
} from "@/features/progress/progress.types";
import { useDisplayTimeZone } from "@/lib/i18n/format/use-display-time-zone";

/**
 * How the reader did at one exercise over time (E09-T03), always only their
 * own sessions (D10): the best and the change, the chart, the metrics and
 * the sessions behind them.
 *
 * The whole history comes with the page. The metric and the time range live
 * in the URL (`?metric=&range=`) and only rewrite it, replacing the history
 * entry, so switching never asks the server, a shared link or a reload shows
 * the same, and Back leaves the page. Another exercise is a visit of its own
 * that keeps both; a metric the exercise doesn't have falls back to its
 * first.
 */
export default function ExerciseProgressPage({
  exercise,
  loggedExercises,
  attempts,
}: ExerciseProgressPageProps) {
  const translate = useTranslations("progress");
  const locale = useLocale();
  const now = useNow();
  const timeZone = useDisplayTimeZone();
  const { url } = usePage();
  const contentRef = useRef<HTMLDivElement>(null);
  const selection = parseProgressSelection(url);
  const { range } = selection;
  const metrics = useMemo(() => getProgressMetrics(attempts), [attempts]);
  const metric =
    metrics.find((offered) => offered === selection.metric) ?? metrics[0];
  const {
    attempts: attemptsInRange,
    points,
    best,
    change,
  } = useMemo(
    () => buildExerciseProgress({ attempts, metric, range, now, timeZone }),
    [attempts, metric, range, now, timeZone],
  );

  const select = (changes: Partial<ProgressSelection>) => {
    router.replace({
      url: getExerciseProgressPath(locale, exercise.id, {
        ...selection,
        ...changes,
      }),
      preserveState: true,
      preserveScroll: true,
    });
  };
  const selectRange = (nextRange: ProgressSelection["range"]) =>
    select({ range: nextRange });

  const showAllTime = () => {
    // The pressed button gives way to the chart.
    contentRef.current?.focus({ preventScroll: true });
    selectRange("all");
  };

  return (
    <>
      <PageHeader
        title={
          <ExerciseSwitcher
            exercise={exercise}
            loggedExercises={loggedExercises}
            onSelect={(exerciseId) =>
              router.visit(
                getExerciseProgressPath(locale, exerciseId, selection),
              )
            }
          />
        }
        backHref={getAppPath(locale, "progress")}
        subtitle={
          // The same name can be on several machines ("Bench press").
          exercise.machineName !== null && (
            <p className="text-sm text-muted-foreground">
              {exercise.machineName}
            </p>
          )
        }
        action={
          attempts.length > 0 && (
            <RangeMenu
              variant="icon"
              range={range}
              onSelect={selectRange}
              className="lg:hidden"
            />
          )
        }
      />
      {attempts.length === 0 ? (
        <EmptyState
          icon={<ChartLine aria-hidden="true" size={20} strokeWidth={1.5} />}
          message={translate("emptyExercise")}
          action={
            <Button variant="secondary" asChild>
              <Link href={getExercisePath(locale, exercise.id)}>
                {translate("viewExercise")}
              </Link>
            </Button>
          }
        />
      ) : (
        <div
          ref={contentRef}
          tabIndex={-1}
          className="flex flex-col gap-7 outline-none lg:gap-8"
        >
          {best !== null && (
            <ProgressHeadline
              metric={metric}
              range={range}
              best={best}
              change={change}
            />
          )}
          {change === null ? (
            <ProgressChartEmpty
              attempts={attempts}
              countInRange={attemptsInRange.length}
              metric={metric}
              onShowAll={showAllTime}
            />
          ) : (
            <ProgressChart
              metric={metric}
              range={range}
              points={points}
              change={change}
            />
          )}
          {/* Under the chart on phones (thumbs), above everything on desktop. */}
          <div className="lg:order-first lg:flex lg:flex-wrap lg:gap-2">
            <MetricButtons
              metrics={metrics}
              selected={metric}
              onSelect={(nextMetric) => select({ metric: nextMetric })}
            />
            <RangeMenu
              variant="pill"
              range={range}
              onSelect={selectRange}
              className="hidden lg:inline-flex"
            />
          </div>
          {attemptsInRange.length > 0 && (
            <ProgressHistory
              key={`${exercise.id} ${range}`}
              attempts={attemptsInRange}
              metric={metric}
            />
          )}
        </div>
      )}
    </>
  );
}
