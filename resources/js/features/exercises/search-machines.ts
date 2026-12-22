import * as z from "zod/mini";

import { requestJson } from "@/lib/http/request-json";

import { buildCatalogListQuery, isSearchableQuery } from "./catalog-query";
import { machineMatchSchema, machineSummarySchema } from "./schemas";

import type { CatalogListOptions } from "./exercises.types";
import type { MachineMatch, MachineSummary } from "./machines.types";

/**
 * Ranks machines for `query` by any of their names, in EN or LT, ignoring
 * case, accents and small typos ("hantel" finds Dumbbells): exact name,
 * name prefix, word prefix, then trigram similarity; equal scores
 * alphabetical.
 *
 * @throws {Error} When the search fails or `signal` aborts it.
 */
export async function searchMachines(
  query: string,
  { locale, limit, signal }: CatalogListOptions,
): Promise<MachineMatch[]> {
  if (!isSearchableQuery(query)) return [];

  const result = await requestJson({
    method: "GET",
    url: `/actions/machines/search?${buildCatalogListQuery({ query, locale, limit })}`,
    schema: z.array(machineMatchSchema),
    signal,
  });
  if (!result.ok) throw new Error(`Machine search failed: ${result.error}`);
  return result.data;
}

/**
 * What the machine picker shows before typing: the machines most catalog
 * exercises use (dumbbells, barbell, cable machine…).
 *
 * @throws {Error} When the request fails or `signal` aborts it.
 */
export async function fetchMachineSuggestions({
  locale,
  limit,
  signal,
}: CatalogListOptions): Promise<MachineSummary[]> {
  const result = await requestJson({
    method: "GET",
    url: `/actions/machines/suggestions?${buildCatalogListQuery({ locale, limit })}`,
    schema: z.array(machineSummarySchema),
    signal,
  });
  if (!result.ok) {
    throw new Error(`Machine suggestions failed: ${result.error}`);
  }
  return result.data;
}
