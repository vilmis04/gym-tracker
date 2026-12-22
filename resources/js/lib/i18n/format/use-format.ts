import { useMemo } from "react";
import { useLocale, useNow, useTranslations } from "use-intl";

import { createFormatPresets } from "./create-format-presets";
import { useDisplayTimeZone } from "./use-display-time-zone";

import type { FormatPresets, UseFormatOptions } from "./format.types";

/**
 * Formatting presets for client components (E03-T03): `weight`,
 * `weightValue`, `date`, `dateTime`, `weekdayTime`, `time`, `shortWeekday`,
 * `dayOfMonth`, `recentDate`,
 * `relative`, `duration` in the active locale.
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
 *
 * A calendar day that isn't a moment ("2026-12-17") must not shift with the
 * reader's zone: parse it as UTC and pass `fixedTimeZone: "UTC"`.
 */
export function useFormat({
  fixedTimeZone,
}: UseFormatOptions = {}): FormatPresets {
  const locale = useLocale();
  const displayTimeZone = useDisplayTimeZone();
  const timeZone = fixedTimeZone ?? displayTimeZone;
  const now = useNow();
  const translate = useTranslations("format");

  return useMemo(
    () => createFormatPresets({ locale, timeZone, now, translate }),
    [locale, timeZone, now, translate],
  );
}
