import { InfiniteScroll, Link } from "@inertiajs/react";
import { ChevronRight, Dumbbell } from "lucide-react";
import { useLocale, useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { SpokenComma } from "@/components/ui/spoken-comma";
import { cn } from "@/lib/utils/cn";

import { getExercisePath } from "../library-url";

import type {
  LibraryExerciseListProps,
  LibraryExerciseRowProps,
} from "../library.types";

/**
 * The library's exercises (E06-T07), 30 at a time: the next page loads as
 * the end of the list comes within 800 px (Inertia's <InfiniteScroll>, an
 * IntersectionObserver), and **Load more** does the same for keyboard and
 * screen reader users. The URL keeps the filters, not the page, so a
 * reload starts at the top.
 *
 * Rows are cheap to keep: text only, and `content-visibility: auto` lets
 * the browser skip laying out and painting rows off screen, so hundreds of
 * them scroll smoothly without a virtualized list (which would break the
 * browser's find and Back restoring the scroll position).
 */
export function LibraryExerciseList({
  exercises,
  isOnlyDoneFilter,
  onClearFilters,
}: LibraryExerciseListProps) {
  const translate = useTranslations("exercises");

  return (
    <div className="flex flex-col">
      <p role="status" className="sr-only">
        {translate("libraryShownCount", { count: exercises.length })}
      </p>
      {exercises.length === 0 && (
        <EmptyState
          icon={<Dumbbell aria-hidden="true" size={20} strokeWidth={1.5} />}
          message={
            isOnlyDoneFilter
              ? translate("libraryEmptyDone")
              : translate("libraryEmptyFiltered")
          }
          action={
            isOnlyDoneFilter ? undefined : (
              <Button variant="secondary" onClick={onClearFilters}>
                {translate("libraryClearFilters")}
              </Button>
            )
          }
        />
      )}
      <InfiniteScroll
        data="exercises"
        as="ul"
        buffer={NEXT_PAGE_BUFFER_PX}
        preserveUrl
        onlyNext
        aria-label={translate("libraryListLabel")}
        className="flex flex-col"
        next={({ hasMore, loading, fetch }) =>
          hasMore && (
            <div className="flex justify-center py-4">
              <Button
                variant="secondary"
                onClick={fetch}
                isLoading={loading}
                loadingLabel={translate("libraryLoading")}
              >
                {translate("libraryLoadMore")}
              </Button>
            </div>
          )
        }
      >
        {exercises.map((exercise) => (
          <LibraryExerciseRow key={exercise.id} exercise={exercise} />
        ))}
      </InfiniteScroll>
    </div>
  );
}

// Starts loading the next page about two screens before the end.
const NEXT_PAGE_BUFFER_PX = 800;

const LibraryExerciseRow = ({ exercise }: LibraryExerciseRowProps) => {
  const locale = useLocale();

  return (
    <li className="border-b border-border [contain-intrinsic-size:auto_4.5rem] [content-visibility:auto] last:border-b-0">
      <Link
        href={getExercisePath(locale, exercise.id)}
        className={cn(
          "flex min-h-16 items-center gap-3 rounded-sm py-3 hover:bg-surface/60",
          FOCUS_RING_CLASS_NAME,
        )}
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 break-words">
          <span className="text-base font-medium text-foreground">
            {exercise.displayName}
            {(exercise.machineName !== null || exercise.tags.length > 0) && (
              <SpokenComma />
            )}
          </span>
          {exercise.machineName !== null && (
            <span className="text-sm text-muted-foreground">
              {exercise.machineName}
              {exercise.tags.length > 0 && <SpokenComma />}
            </span>
          )}
          {exercise.tags.length > 0 && (
            <span className="truncate text-sm text-muted-foreground">
              {exercise.tags.map(({ label }) => label).join(" · ")}
            </span>
          )}
        </span>
        <ChevronRight
          aria-hidden="true"
          size={20}
          strokeWidth={1.5}
          className="shrink-0 text-muted-foreground"
        />
      </Link>
    </li>
  );
};
