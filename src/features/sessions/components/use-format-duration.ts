import { useTranslations } from "next-intl";
import { useCallback } from "react";

/**
 * Formats how long a session lasted or has been running (E07-T05): "42 min",
 * "1 h 5 min" / "1 val. 5 min", whole minutes, never negative.
 */
export function useFormatDuration(): (milliseconds: number) => string {
  const translate = useTranslations("sessions");
  return useCallback(
    (milliseconds: number) => {
      const totalMinutes = Math.max(
        0,
        Math.floor(milliseconds / MINUTE_MILLISECONDS),
      );
      const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
      const minutes = totalMinutes % MINUTES_PER_HOUR;
      return hours === 0
        ? translate("durationMinutes", { minutes })
        : translate("durationHours", { hours, minutes });
    },
    [translate],
  );
}

const MINUTE_MILLISECONDS = 60 * 1000;

const MINUTES_PER_HOUR = 60;
