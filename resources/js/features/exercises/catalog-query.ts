import type { CatalogListQuery } from "./exercises.types";

/**
 * Mirrors the server (catalogSearchMinQueryLength in actions): shorter
 * exercise and machine queries find nothing, so they aren't sent; the
 * pickers show their suggestions instead.
 */
export const CATALOG_SEARCH_MIN_QUERY_LENGTH = 2;

/** The query string of the catalog's list endpoints: `q`, `locale`, `limit`. */
export function buildCatalogListQuery({
  query,
  locale,
  limit,
}: CatalogListQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query !== undefined) params.set("q", query);
  params.set("locale", locale);
  if (limit !== undefined) params.set("limit", String(limit));
  return params;
}

/** Whether `query` is long enough to send to a catalog search. */
export function isSearchableQuery(query: string): boolean {
  return query.trim().length >= CATALOG_SEARCH_MIN_QUERY_LENGTH;
}
