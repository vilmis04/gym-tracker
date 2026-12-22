import { Link } from "@inertiajs/react";
import { ChartLine, Dumbbell, History } from "lucide-react";
import { useMemo, useRef } from "react";
import { useLocale, useTranslations } from "use-intl";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { PageHeader } from "@/components/common/page/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ActivityHeatmap } from "@/features/progress/components/activity-heatmap";
import { ExerciseOverviewList } from "@/features/progress/components/exercise-overview-list";
import { ExerciseSortMenu } from "@/features/progress/components/exercise-sort-menu";
import { getProgressPillClassName } from "@/features/progress/components/progress-pill";
import { TagFilter } from "@/features/progress/components/tag-filter";
import { TagFilterSummary } from "@/features/progress/components/tag-filter-summary";
import { TrainingNumbers } from "@/features/progress/components/training-numbers";
import { useOverviewSelection } from "@/features/progress/components/use-overview-selection";
import {
  filterByTags,
  listTagChoices,
} from "@/features/progress/filter-by-tags";
import { progressOverviewTabSchema } from "@/features/progress/progress-paths";
import type { ProgressOverviewPageProps } from "@/features/progress/progress.types";
import { SessionHistoryList } from "@/features/sessions/components/session-history-list";
import { getNewSessionPath } from "@/features/sessions/session-paths";

/**
 * The progress overview (E09-T05): this month's numbers, then **By
 * exercise** (every logged exercise with its trend) and **By session** (the
 * activity heatmap over the sessions), each item leading to its details.
 *
 * The tag filter (E09-T06) between them is for everything below it, whichever
 * tab is open; the numbers above are of all training. The browser filters the
 * exercises, the server the volumes and the sessions.
 */
export default function ProgressOverviewPage({
  tags,
  trainingOverview,
  exercises,
  sessions,
}: ProgressOverviewPageProps) {
  const translateNav = useTranslations("nav");
  const translate = useTranslations("progress");
  const translateSessions = useTranslations("sessions");
  const locale = useLocale();
  const translateExercises = useTranslations("exercises");
  const { selection, isLoading, select } = useOverviewSelection();
  const tagFilterRef = useRef<HTMLDivElement>(null);
  const isFiltered = selection.tags.length > 0;
  const filteredExercises = useMemo(
    () => filterByTags(exercises, selection.tags),
    [exercises, selection.tags],
  );
  const tagChoices = listTagChoices({
    tags,
    exercises,
    selected: selection.tags,
  });
  const chosenTagLabels = tagChoices
    .filter(({ slug }) => selection.tags.includes(slug))
    .map(({ label }) => label);

  const clearTags = () => {
    select({ tags: [] });
    // The pressed button goes away with the filter.
    tagFilterRef.current?.focus();
  };

  const startSessionButton = (
    <Button asChild>
      <Link href={getNewSessionPath(locale)}>
        {translateSessions("startSession")}
      </Link>
    </Button>
  );
  const clearTagsButton = (
    <Button variant="secondary" onClick={clearTags}>
      {translateExercises("libraryClearFilters")}
    </Button>
  );
  const libraryPath = getAppPath(locale, "exercises");
  const libraryLabel = (
    <>
      <Dumbbell aria-hidden="true" size={20} strokeWidth={1.5} />
      {translate("libraryLink")}
    </>
  );

  // Someone who left every session they logged in still has exercises.
  if (trainingOverview === null && exercises.length === 0) {
    return (
      <>
        <PageHeader title={translateNav("progress")} />
        <EmptyState
          icon={<ChartLine aria-hidden="true" size={20} strokeWidth={1.5} />}
          message={translate("emptyOverview")}
          action={
            <div className="flex flex-wrap justify-center gap-3">
              {startSessionButton}
              <Button variant="secondary" asChild>
                <Link href={libraryPath}>{libraryLabel}</Link>
              </Button>
            </div>
          }
        />
      </>
    );
  }

  return (
    <>
      <PageHeader title={translateNav("progress")} />
      {trainingOverview !== null && (
        <TrainingNumbers overview={trainingOverview} />
      )}
      {tagChoices.length > 0 && (
        <section
          aria-label={translate("tagFilter")}
          className="flex flex-col gap-4"
        >
          <TagFilter
            ref={tagFilterRef}
            choices={tagChoices}
            selected={selection.tags}
            onChange={(nextTags) => select({ tags: nextTags })}
          />
          <TagFilterSummary
            tagLabels={chosenTagLabels}
            exercises={filteredExercises}
            volumeThisMonthKg={trainingOverview?.volumeThisMonthKg ?? null}
            isLoading={isLoading}
            onClear={clearTags}
          />
        </section>
      )}
      <Tabs
        value={selection.tab}
        onValueChange={(tab) =>
          select({ tab: progressOverviewTabSchema.parse(tab) })
        }
      >
        <TabsList aria-label={translate("overviewTabs")}>
          <TabsTrigger value="exercises">
            {translate("tabExercises")}
          </TabsTrigger>
          <TabsTrigger value="sessions">{translate("tabSessions")}</TabsTrigger>
        </TabsList>
        <TabsContent value="exercises" className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {exercises.length > 0 && (
              <ExerciseSortMenu
                sort={selection.sort}
                onSelect={(sort) => select({ sort })}
              />
            )}
            <Link
              href={libraryPath}
              className={getProgressPillClassName({ isSelected: false })}
            >
              {libraryLabel}
            </Link>
          </div>
          {filteredExercises.length > 0 ? (
            <ExerciseOverviewList
              exercises={filteredExercises}
              sort={selection.sort}
            />
          ) : (
            <EmptyState
              icon={
                <ChartLine aria-hidden="true" size={20} strokeWidth={1.5} />
              }
              message={translate(
                isFiltered ? "emptyFilteredExercises" : "emptyExercises",
              )}
              action={isFiltered ? clearTagsButton : startSessionButton}
            />
          )}
        </TabsContent>
        <TabsContent
          value="sessions"
          aria-busy={isLoading}
          className="flex flex-col gap-6 transition-opacity duration-150 ease-out aria-busy:opacity-50"
        >
          {trainingOverview !== null && (
            <ActivityHeatmap
              calendar={trainingOverview.calendar}
              isFiltered={isFiltered}
            />
          )}
          {isFiltered && sessions.data.length === 0 ? (
            <EmptyState
              icon={<History aria-hidden="true" size={20} strokeWidth={1.5} />}
              message={translate("emptyFilteredSessions")}
              action={clearTagsButton}
            />
          ) : (
            <SessionHistoryList
              // A new list cancels its next page still loading for the old
              // tags, which Inertia would add to the new ones' sessions.
              key={`${selection.tags.join()}-${isLoading}`}
              sessions={sessions.data}
              pageProp="sessions"
            />
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}
