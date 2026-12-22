import { z } from "zod";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import type { Locale } from "@/lib/i18n/i18n.types";

import { PROGRESS_RANGES } from "./filter-by-range";

import type { ProgressSelection } from "./progress.types";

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
