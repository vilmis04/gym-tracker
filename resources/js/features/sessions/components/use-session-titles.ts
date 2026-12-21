import { useMemo } from "react";
import { useTranslations } from "use-intl";

import { useDisplayTimeZone } from "@/lib/i18n/format/use-display-time-zone";

import { getWeekday } from "../session-title";

import type { SessionTitles } from "../sessions.types";

/**
 * Session titles in the active language: a session without its own title
 * is called after the weekday it's scheduled on, in the time zone dates
 * are shown in ("Antradienio treniruotė" / "Tuesday session").
 */
export function useSessionTitles(): SessionTitles {
  const translate = useTranslations("sessions");
  const timeZone = useDisplayTimeZone();

  return useMemo(() => {
    const getDefaultTitle = (date: Date) =>
      translate(`defaultTitle${getWeekday(date, timeZone)}`);
    return {
      getDefaultTitle,
      getTitle: ({ title, scheduledAt }) =>
        title ?? getDefaultTitle(new Date(scheduledAt)),
    };
  }, [translate, timeZone]);
}
