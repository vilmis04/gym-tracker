import { useNow } from "use-intl";

import { useFormat } from "@/lib/i18n/format/use-format";

import type { SessionDurationOptions } from "../sessions.types";

/**
 * How long a session has run ("42 min", "1 h 5 min"): since it started,
 * until it completed or, while it is active, until now, following the clock
 * every 30 s. "0 min" before it starts. Shared by the session page's status
 * (useSessionTime) and Home's active session card (E07-T07).
 */
export function useSessionDuration({
  startedAt,
  completedAt,
}: SessionDurationOptions): string {
  const format = useFormat();
  const now = useNow({ updateInterval: CLOCK_UPDATE_INTERVAL_MS });
  const minutes =
    startedAt === null
      ? 0
      : getMinutesBetween(
          new Date(startedAt),
          completedAt === null ? now : new Date(completedAt),
        );
  return format.duration(minutes);
}

const getMinutesBetween = (start: Date, end: Date) =>
  Math.floor((end.getTime() - start.getTime()) / MILLISECONDS_PER_MINUTE);

// Minutes are the finest unit shown.
const CLOCK_UPDATE_INTERVAL_MS = 30_000;
const MILLISECONDS_PER_MINUTE = 60_000;
