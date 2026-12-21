import { useCallback } from "react";
import { useTranslations } from "use-intl";

import { useFormat } from "@/lib/i18n/format/use-format";

import { formatSetSummary } from "../format-sets";

import type { DisplayedSet } from "../logging.types";

/**
 * `formatSetSummary` in the page's language for the sets as shown; a new
 * set that couldn't be saved isn't logged, so it doesn't count.
 */
export function useSetSummary() {
  const translate = useTranslations("logging");
  const format = useFormat();

  return useCallback(
    (sets: readonly DisplayedSet[]) =>
      formatSetSummary(
        sets.filter(({ isNew, status }) => !(isNew && status === "failed")),
        { format, translate },
      ),
    [format, translate],
  );
}
