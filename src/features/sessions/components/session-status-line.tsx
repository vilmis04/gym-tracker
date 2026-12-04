"use client";

import { useTranslations } from "next-intl";

import { useFormat } from "@/lib/i18n/format/use-format";
import { cn } from "@/lib/utils/cn";

import { getSessionStart } from "../session-start";
import { useCurrentMinute } from "./use-current-minute";
import { useFormatDuration } from "./use-format-duration";

import type { SessionStatus, SessionStatusLineProps } from "../sessions.types";

/**
 * A session's status under its title (E07-T05), as on the mock-ups: "Active
 * · 42 min" (running time, ticking each minute; in the primary color),
 * "Planned · {date time}", "Completed · {date time}", "Cancelled · {date
 * time}" (when it started, or was planned). Times are in the user's time
 * zone, like the Sessions list (client-side, so both agree). Until the
 * clock is known on the client, an active session shows just "Active".
 */
export function SessionStatusLine({ session }: SessionStatusLineProps) {
  const translate = useTranslations("sessions");
  const format = useFormat();
  const formatDuration = useFormatDuration();
  const currentMinute = useCurrentMinute();
  const status = translate(STATUS_KEYS[session.status]);

  const describeWhen = (): string | null => {
    switch (session.status) {
      case "active":
        return currentMinute === null
          ? null
          : formatDuration(
              currentMinute.getTime() - getSessionStart(session).getTime(),
            );
      case "completed":
        return format.dateTime(
          new Date(session.completedAt ?? session.scheduledAt),
        );
      default:
        return format.dateTime(getSessionStart(session));
    }
  };
  const when = describeWhen();

  return (
    <span
      className={cn(session.status === "active" && "font-medium text-primary")}
    >
      {when === null ? status : translate("statusLine", { status, when })}
    </span>
  );
}

const STATUS_KEYS = {
  planned: "statusPlanned",
  active: "statusActive",
  completed: "statusCompleted",
  cancelled: "statusCancelled",
} as const satisfies Record<SessionStatus, string>;
