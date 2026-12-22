import { useMemo } from "react";
import { useLocale, useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useFormat } from "@/lib/i18n/format/use-format";

import type { TagFilterSummaryProps } from "../progress.types";

/**
 * What the chosen tags leave (E09-T06): how many exercises ("5 exercises
 * tagged Legs or Back", read out as it changes), their volume this month and
 * the way back to everything. It names the tags, since the row of chips may
 * hide some, and says that the numbers above it aren't filtered. Empty
 * without tags.
 */
export function TagFilterSummary({
  tagLabels,
  exercises,
  volumeThisMonthKg,
  isLoading,
  onClear,
}: TagFilterSummaryProps) {
  const translate = useTranslations("progress");
  const translateExercises = useTranslations("exercises");
  const locale = useLocale();
  const format = useFormat();
  const listFormat = useMemo(
    () => new Intl.ListFormat(locale, { type: "disjunction" }),
    [locale],
  );
  const isFiltered = tagLabels.length > 0;
  const isBodyweightOnly =
    exercises.length > 0 && exercises.every(({ isBodyweight }) => isBodyweight);

  return (
    <div className={isFiltered ? "flex flex-col gap-3" : "sr-only"}>
      <div className="flex items-center justify-between gap-4">
        <p role="status" className="min-w-0 text-base font-medium">
          {isFiltered &&
            translate("tagFilterResult", {
              count: exercises.length,
              tags: listFormat.format(tagLabels),
            })}
        </p>
        {isFiltered && (
          <Button variant="secondary" size="sm" onClick={onClear}>
            {translateExercises("libraryClearFilters")}
          </Button>
        )}
      </div>
      {isFiltered && volumeThisMonthKg !== null && (
        <>
          <dl aria-busy={isLoading}>
            <dt className="text-sm text-muted-foreground">
              {translate("volumeThisMonth")}
            </dt>
            <dd className="mt-1 text-2xl font-semibold tracking-tight">
              {isLoading ? (
                <Skeleton className="h-8 w-32" />
              ) : (
                format.weight(Number(volumeThisMonthKg))
              )}
            </dd>
          </dl>
          <p className="text-sm text-muted-foreground">
            {isBodyweightOnly && `${translate("bodyweightVolume")} `}
            {translate("unfilteredNumbers")}
          </p>
        </>
      )}
    </div>
  );
}
