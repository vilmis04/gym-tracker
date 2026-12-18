import { useCallback, useEffect, useRef } from "react";

import { LibraryExerciseList } from "./library-exercise-list";
import { LibraryFilterBar } from "./library-filter-bar";
import { LibrarySearchField } from "./library-search-field";
import { hasNarrowingFilter, NO_LIBRARY_FILTERS } from "../library-url";
import { useLibraryVisit } from "./use-library-visit";

import type {
  ExerciseLibraryPageProps,
  LibraryFilters,
} from "../library.types";

/**
 * The exercise library's content (E06-T07): search, filters and the list.
 * The filters live in the URL: typing replaces the history entry (Back
 * doesn't step through every keystroke), a filter change adds one (Back
 * undoes it), and Back from an exercise returns to the same list.
 */
export function ExerciseLibrary({
  filters,
  tags,
  machines,
  exercises,
}: ExerciseLibraryPageProps) {
  const visitLibrary = useLibraryVisit();
  // The search runs 300 ms after typing; by then a filter may have changed.
  const latestFiltersRef = useRef(filters);
  useEffect(() => {
    latestFiltersRef.current = filters;
  }, [filters]);

  const search = useCallback(
    (query: string) =>
      visitLibrary(
        { ...latestFiltersRef.current, q: query },
        { isReplacing: true },
      ),
    [visitLibrary],
  );
  const changeFilters = (nextFilters: LibraryFilters) =>
    visitLibrary(nextFilters, { isReplacing: false });

  return (
    <div className="flex flex-col gap-4">
      <LibrarySearchField filters={filters} onSearch={search} />
      <LibraryFilterBar
        filters={filters}
        tags={tags}
        machines={machines}
        onChange={changeFilters}
      />
      <LibraryExerciseList
        exercises={exercises.data}
        isOnlyDoneFilter={filters.isOnlyDone && !hasNarrowingFilter(filters)}
        onClearFilters={() => changeFilters(NO_LIBRARY_FILTERS)}
      />
    </div>
  );
}
