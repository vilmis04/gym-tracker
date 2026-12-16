import { useMemo } from "react";
import { useLocale, useNow, useTimeZone, useTranslations } from "use-intl";

import { DEFAULT_TIME_ZONE } from "../time-zone";
import { createFormatPresets } from "./create-format-presets";
import { useBrowserTimeZone } from "./use-browser-time-zone";

import type { FormatPresets } from "./format.types";

/**
 * Formatting presets for client components (E03-T03): `weight`, `date`,
 * `dateTime`, `relative`, `duration` in the active locale.
 *
 * ```tsx
 * const format = useFormat();
 * <p>{format.weight(57.5)} · {format.relative(session.endedAt)}</p>
 * ```
 *
 * Times are in the browser's time zone; before it is known (tests, or a
 * render without a browser) in the provider's, the `timeZone` prop the
 * server shares from the time zone cookie. `relative()` counts from the
 * provider's `now` if it has one, else from when the component mounted
 * (use-intl's `useNow()`).
 */
export function useFormat(): FormatPresets {
  const locale = useLocale();
  const providerTimeZone = useTimeZone() ?? DEFAULT_TIME_ZONE;
  const browserTimeZone = useBrowserTimeZone();
  const now = useNow();
  const translate = useTranslations("format");
  const timeZone = browserTimeZone ?? providerTimeZone;

  return useMemo(
    () => createFormatPresets({ locale, timeZone, now, translate }),
    [locale, timeZone, now, translate],
  );
}
