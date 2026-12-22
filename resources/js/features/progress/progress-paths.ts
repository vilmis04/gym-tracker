import { z } from "zod";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import type { Locale } from "@/lib/i18n/i18n.types";

import { PROGRESS_RANGES } from "./filter-by-range";

import type {
  ProgressOverviewSelection,
  ProgressSelection,
} from "./progress.types";

/** What the page shows when its URL doesn't say (or says something unknown). */
export const DEFAULT_PROGRESS_RANGE = "3m";

/**
 * How the reader did at an exercise (E09-T03),
 * `/{locale}/progress/exercise/{id}?metric=volume&range=6m`. The metric and
 * range are left out while they are the defaults.
 */
export function getExerciseProgressPath(
  locale: Locale,
  exerciseId: string,
  { metric, range }: ProgressSelection = NO_SELECTION,
): string {
  const parameters = new URLSearchParams();
  if (metric !== null) parameters.set("metric", metric);
  if (range !== DEFAULT_PROGRESS_RANGE) parameters.set("range", range);

  const path = `${getAppPath(locale, "progress")}/exercise/${encodeURIComponent(exerciseId)}`;
  return parameters.size === 0 ? path : `${path}?${parameters}`;
}

/**
 * The metric and range a page URL asks for. Anything unknown counts as not
 * asked, so a mistyped or old link still opens.
 */
export function parseProgressSelection(url: string): ProgressSelection {
  // Inertia's page URL has no origin; the base is only there to parse it.
  const { searchParams } = new URL(url, "http://localhost");
  return selectionSchema.parse({
    metric: searchParams.get("metric"),
    range: searchParams.get("range"),
  });
}

/**
 * The progress overview (E09-T05), `/{locale}/progress?tab=sessions` or
 * `?sort=name`; the defaults are left out.
 */
export function getProgressOverviewPath(
  locale: Locale,
  { tab, sort }: ProgressOverviewSelection,
): string {
  const parameters = new URLSearchParams();
  if (tab !== DEFAULT_OVERVIEW_TAB) parameters.set("tab", tab);
  if (sort !== DEFAULT_EXERCISE_SORT) parameters.set("sort", sort);

  const path = getAppPath(locale, "progress");
  return parameters.size === 0 ? path : `${path}?${parameters}`;
}

/** The tab and order an overview URL asks for; unknown ones as not asked. */
export function parseProgressOverviewSelection(
  url: string,
): ProgressOverviewSelection {
  const { searchParams } = new URL(url, "http://localhost");
  return overviewSelectionSchema.parse({
    tab: searchParams.get("tab"),
    sort: searchParams.get("sort"),
  });
}

/** The orders of the exercises, as they are offered. */
export const EXERCISE_SORTS = ["last_done", "most_improved", "name"] as const;

/** Radix hands the tab back as a string. */
export const progressOverviewTabSchema = z.enum(["exercises", "sessions"]);

const DEFAULT_OVERVIEW_TAB = "exercises";
const DEFAULT_EXERCISE_SORT = "last_done";

const overviewSelectionSchema = z.object({
  tab: progressOverviewTabSchema.catch(DEFAULT_OVERVIEW_TAB),
  sort: z.enum(EXERCISE_SORTS).catch(DEFAULT_EXERCISE_SORT),
});

const NO_SELECTION: ProgressSelection = {
  metric: null,
  range: DEFAULT_PROGRESS_RANGE,
};

const selectionSchema = z.object({
  metric: z
    .enum([
      "top_weight",
      "estimated_one_rep_max",
      "volume",
      "total_reps",
      "max_reps",
    ])
    .nullable()
    .catch(null),
  range: z.enum(PROGRESS_RANGES).catch(DEFAULT_PROGRESS_RANGE),
});
