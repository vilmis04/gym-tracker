import { Link, router, usePage } from "@inertiajs/react";
import { ChartLine, Dumbbell } from "lucide-react";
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
import { TrainingNumbers } from "@/features/progress/components/training-numbers";
import {
  getProgressOverviewPath,
  parseProgressOverviewSelection,
  progressOverviewTabSchema,
} from "@/features/progress/progress-paths";
import type {
  ProgressOverviewPageProps,
  ProgressOverviewSelection,
} from "@/features/progress/progress.types";
import { SessionHistoryList } from "@/features/sessions/components/session-history-list";
import { getNewSessionPath } from "@/features/sessions/session-paths";

/**
 * The progress overview (E09-T05): this month's numbers, then **By
 * exercise** (every logged exercise with its trend) and **By session** (the
 * activity heatmap over the sessions), each item leading to its details.
 *
 * Both tabs come with the page. The tab and the exercises' order live in the
 * URL (`?tab=&sort=`) and only rewrite it, as on the Sessions page, so
 * switching asks nothing of the server and Back leaves the page.
 */
export default function ProgressOverviewPage({
  trainingOverview,
  exercises,
  sessions,
}: ProgressOverviewPageProps) {
  const translateNav = useTranslations("nav");
  const translate = useTranslations("progress");
  const translateSessions = useTranslations("sessions");
  const locale = useLocale();
  const { url } = usePage();
  const selection = parseProgressOverviewSelection(url);

  const select = (changes: Partial<ProgressOverviewSelection>) => {
    router.replace({
      url: getProgressOverviewPath(locale, { ...selection, ...changes }),
      preserveState: true,
      preserveScroll: true,
    });
  };

  const startSessionButton = (
    <Button asChild>
      <Link href={getNewSessionPath(locale)}>
        {translateSessions("startSession")}
      </Link>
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
          {exercises.length > 0 ? (
            <ExerciseOverviewList exercises={exercises} sort={selection.sort} />
          ) : (
            <EmptyState
              icon={
                <ChartLine aria-hidden="true" size={20} strokeWidth={1.5} />
              }
              message={translate("emptyExercises")}
              action={startSessionButton}
            />
          )}
        </TabsContent>
        <TabsContent value="sessions" className="flex flex-col gap-6">
          {trainingOverview !== null && (
            <ActivityHeatmap calendar={trainingOverview.calendar} />
          )}
          <SessionHistoryList sessions={sessions.data} pageProp="sessions" />
        </TabsContent>
      </Tabs>
    </>
  );
}
