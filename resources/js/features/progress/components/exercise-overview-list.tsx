import { Link } from "@inertiajs/react";
import { useMemo } from "react";
import { useLocale, useTranslations } from "use-intl";

import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { SpokenComma } from "@/components/ui/spoken-comma";
import { useFormat } from "@/lib/i18n/format/use-format";
import { cn } from "@/lib/utils/cn";

import {
  getExerciseTrend,
  getSparklineValues,
  sortExerciseOverviews,
} from "../exercise-overview";
import { getExerciseProgressPath } from "../progress-paths";
import { ExerciseTrend } from "./exercise-trend";
import { Sparkline } from "./sparkline";
import { useTopSetText } from "./use-top-set-text";

import type {
  ExerciseOverviewListProps,
  ExerciseOverviewRowProps,
} from "../progress.types";

/**
 * The overview's **By exercise** (E09-T05): every logged exercise with its
 * latest top set, when that was, the last 8 sessions as a sparkline and the
 * trend over them, each a link to its progress page.
 */
export function ExerciseOverviewList({
  exercises,
  sort,
}: ExerciseOverviewListProps) {
  const translate = useTranslations("progress");
  const locale = useLocale();
  const sortedExercises = useMemo(
    () => sortExerciseOverviews(exercises, sort, locale),
    [exercises, sort, locale],
  );

  return (
    <ul aria-label={translate("loggedExercises")}>
      {sortedExercises.map((exercise) => (
        <ExerciseOverviewRow key={exercise.id} exercise={exercise} />
      ))}
    </ul>
  );
}

const ExerciseOverviewRow = ({ exercise }: ExerciseOverviewRowProps) => {
  const locale = useLocale();
  const format = useFormat();
  const getTopSetText = useTopSetText();
  const {
    id,
    displayName,
    machineName,
    lastDoneAt,
    isBodyweight,
    recentTopSets,
  } = exercise;
  const latestTopSet = recentTopSets.at(-1);

  return (
    <li className="border-b border-border [contain-intrinsic-size:auto_5.5rem] [content-visibility:auto] last:border-b-0">
      <Link
        href={getExerciseProgressPath(locale, id)}
        className={cn(
          "grid min-h-16 grid-cols-[minmax(0,1fr)_auto_4rem] items-center gap-x-3 rounded-sm py-3 hover:bg-surface/60 lg:grid-cols-[minmax(0,1fr)_16rem_auto_6rem] lg:gap-x-6",
          FOCUS_RING_CLASS_NAME,
        )}
      >
        <span className="flex min-w-0 flex-col gap-0.5 break-words">
          <span className="text-base font-medium text-foreground">
            {displayName}
            <SpokenComma />
          </span>
          {machineName !== null && (
            <span className="text-sm text-muted-foreground">
              {machineName}
              <SpokenComma />
            </span>
          )}
        </span>
        <span className="col-start-1 flex min-w-0 flex-wrap gap-x-1.5 text-sm text-muted-foreground lg:col-start-2 lg:row-start-1 lg:flex-col lg:gap-0.5">
          {latestTopSet !== undefined && (
            <span className="text-foreground tabular-nums lg:text-base">
              {getTopSetText(latestTopSet, isBodyweight)}
              <SpokenComma />
            </span>
          )}
          <span>
            {format.recentDate(new Date(lastDoneAt))}
            <SpokenComma />
          </span>
        </span>
        <Sparkline
          values={getSparklineValues(exercise)}
          className="col-start-2 row-span-2 row-start-1 lg:col-start-3 lg:row-span-1"
        />
        <span className="col-start-3 row-span-2 row-start-1 flex justify-end lg:col-start-4 lg:row-span-1">
          <ExerciseTrend
            trend={getExerciseTrend(exercise)}
            sessionCount={recentTopSets.length}
            isBodyweight={isBodyweight}
          />
        </span>
      </Link>
    </li>
  );
};
