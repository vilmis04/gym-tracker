import { router, usePage } from "@inertiajs/react";
import { useMemo, useState } from "react";
import { useLocale } from "use-intl";

import {
  getProgressOverviewPath,
  parseProgressOverviewSelection,
} from "../progress-paths";

import type { ProgressOverviewSelection } from "../progress.types";

/**
 * What the overview shows, which lives in its URL (`?tab=&sort=&tags=`), and
 * how to change it. The tab and order only rewrite the URL. The tags also
 * ask the server for what it computes from them (the volumes and matching
 * sessions), keeping the rest. Either way the history entry is replaced, so
 * Back leaves the page and returns to it as it was.
 *
 * Until the server answers, `selection` is already the new one and
 * `isLoading` tells that the volumes and sessions are still of the old: chips
 * pressed in a row add up, and the exercises, which the browser filters, change
 * at once.
 */
export function useOverviewSelection() {
  const locale = useLocale();
  const { url } = usePage();
  const [requested, setRequested] = useState<ProgressOverviewSelection | null>(
    null,
  );
  const shown = useMemo(() => parseProgressOverviewSelection(url), [url]);
  const selection = requested ?? shown;

  const select = (changes: Partial<ProgressOverviewSelection>) => {
    const next = { ...selection, ...changes };
    const nextUrl = getProgressOverviewPath(locale, next);
    // While a request runs, its answer would undo a mere rewrite of the URL.
    if (changes.tags === undefined && requested === null) {
      router.replace({
        url: nextUrl,
        preserveState: true,
        preserveScroll: true,
      });
      return;
    }

    setRequested(next);
    router.get(
      nextUrl,
      {},
      {
        replace: true,
        preserveState: true,
        preserveScroll: true,
        only: ["trainingOverview", "sessions"],
        reset: ["sessions"],
        // A newer choice interrupted this one and is still on its way.
        onFinish: ({ interrupted }) => {
          if (!interrupted) setRequested(null);
        },
      },
    );
  };

  return { selection, isLoading: requested !== null, select };
}
