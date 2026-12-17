import { getAppPath } from "@/components/common/app-shell/nav-items";
import { type Locale } from "@/lib/i18n/i18n.types";

import { CATALOG_SEARCH_MIN_QUERY_LENGTH } from "./catalog-query";

import type { BuildLibraryUrlInput, LibraryFilters } from "./library.types";

export const NO_LIBRARY_FILTERS: LibraryFilters = {
  q: "",
  tags: [],
  machineId: null,
  isOnlyDone: false,
};

/**
 * The library's URL for `filters`, the query string handlers/exercises
 * reads: `/lt/exercises?q=bench&tags=legs,barbell&machine=<id>&done=1`,
 * without the parameters left at their defaults. Tag slugs are snake_case,
 * so the commas stay readable.
 */
export function buildLibraryUrl({
  locale,
  filters,
}: BuildLibraryUrlInput): string {
  const parameters: string[] = [];
  if (filters.q !== "") parameters.push(`q=${encodeURIComponent(filters.q)}`);
  if (filters.tags.length > 0) {
    parameters.push(`tags=${filters.tags.map(encodeURIComponent).join(",")}`);
  }
  if (filters.machineId !== null) {
    parameters.push(`machine=${encodeURIComponent(filters.machineId)}`);
  }
  if (filters.isOnlyDone) parameters.push("done=1");

  const path = getAppPath(locale, "exercises");
  return parameters.length === 0 ? path : `${path}?${parameters.join("&")}`;
}

export function getExercisePath(locale: Locale, exerciseId: string): string {
  return `${getAppPath(locale, "exercises")}/${encodeURIComponent(exerciseId)}`;
}

/**
 * The search the library sends for what is typed: trimmed, and empty while
 * too short to search (the server ignores it then too).
 */
export function toLibraryQuery(text: string): string {
  const query = text.trim();
  return [...query].length < CATALOG_SEARCH_MIN_QUERY_LENGTH ? "" : query;
}

/** Whether anything narrows the list besides "only exercises I've done". */
export function hasNarrowingFilter(filters: LibraryFilters): boolean {
  return (
    filters.q !== "" || filters.tags.length > 0 || filters.machineId !== null
  );
}
