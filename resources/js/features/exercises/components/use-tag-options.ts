import { useEffect, useState } from "react";
import { useLocale } from "use-intl";

import { fetchTagOptions } from "../exercise-actions";

import type { TagOption } from "../exercises.types";

/**
 * Every tag, labeled in the reader's language, for the exercise form's
 * chips and "+ Tag": `null` while loading; empty if loading failed (the
 * chips then show the labels the exercise came with, and "+ Tag" offers
 * nothing).
 */
export function useTagOptions(): readonly TagOption[] | null {
  const locale = useLocale();
  const [options, setOptions] = useState<readonly TagOption[] | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetchTagOptions({ locale, signal: controller.signal }).then(
      (result) => {
        if (!controller.signal.aborted)
          setOptions(result.ok ? result.data : []);
      },
    );
    return () => controller.abort();
  }, [locale]);

  return options;
}
