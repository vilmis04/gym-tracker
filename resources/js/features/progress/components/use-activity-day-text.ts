import { useMemo } from "react";
import { useTranslations } from "use-intl";

import { useFormat } from "@/lib/i18n/format/use-format";

import { parseCalendarDay } from "../activity-heatmap";

import type { HeatmapDay } from "../progress.types";

/**
 * A heatmap square in words: "December 17, 2026" and "1 session, 4,250 kg
 * volume" (no volume when it is 0), or "No session".
 */
export function useActivityDayText() {
  const translate = useTranslations("progress");
  const translateCount = useTranslations("counts");
  // Calendar days, already in the reader's time zone.
  const format = useFormat({ fixedTimeZone: "UTC" });

  return useMemo(() => {
    const describeActivity = ({ activity }: HeatmapDay) => {
      if (activity === null) return translate("activityNone");
      const volumeKg = Number(activity.volumeKg);
      const sessions = translateCount("sessions", {
        count: activity.sessions.length,
      });
      return volumeKg === 0
        ? sessions
        : [
            sessions,
            translate("activityVolume", { weight: format.weight(volumeKg) }),
          ].join(", ");
    };

    return {
      formatDay: ({ date }: HeatmapDay) => format.date(parseCalendarDay(date)),
      describeActivity,
    };
  }, [translate, translateCount, format]);
}
