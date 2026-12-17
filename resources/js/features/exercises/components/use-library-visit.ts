import { router } from "@inertiajs/react";
import { useCallback } from "react";
import { useLocale } from "use-intl";

import { buildLibraryUrl } from "../library-url";

import type { LibraryFilters, VisitLibraryOptions } from "../library.types";

/**
 * Opens the library with other filters, keeping the page mounted (the
 * search field keeps focus): only the filters and the first page of
 * exercises are fetched, and the pages loaded so far are dropped. The URL
 * holds the filters, so Back and a shared link restore them.
 */
export function useLibraryVisit() {
  const locale = useLocale();

  return useCallback(
    (filters: LibraryFilters, { isReplacing }: VisitLibraryOptions) => {
      router.get(
        buildLibraryUrl({ locale, filters }),
        {},
        {
          preserveState: true,
          preserveScroll: true,
          replace: isReplacing,
          only: ["filters", "exercises"],
          reset: ["exercises"],
        },
      );
    },
    [locale],
  );
}
