"use client";

import { useTranslations } from "next-intl";

import { useFormatDuration } from "./use-format-duration";

import type { SessionSummaryProps } from "../sessions.types";

/**
 * A completed session's short summary on its page (E07-T05), where Complete
 * lands until the session summary screen exists (E09-T02): how long it
 * took and how many people trained. Exercise and set counts ("5 exercises
 * · 42 sets") come with logging (E08).
 */
export function SessionSummary({ session }: SessionSummaryProps) {
  const translate = useTranslations("sessions");
  const formatDuration = useFormatDuration();
  const goingCount = session.participants.filter(
    ({ inviteStatus }) => inviteStatus === "accepted",
  ).length;
  const duration =
    session.startedAt === null || session.completedAt === null
      ? null
      : formatDuration(
          new Date(session.completedAt).getTime() -
            new Date(session.startedAt).getTime(),
        );

  return (
    <section
      aria-label={translate("summary")}
      className="grid grid-cols-2 gap-4 rounded-xl bg-surface p-4.5"
    >
      {duration !== null && (
        <div className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">
            {translate("summaryDuration")}
          </span>
          <span className="text-xl font-semibold tabular-nums">{duration}</span>
        </div>
      )}
      <div className="flex flex-col gap-1">
        <span className="text-sm text-muted-foreground">
          {translate("summaryPeople")}
        </span>
        <span className="text-xl font-semibold tabular-nums">
          {translate("peopleCount", { count: goingCount })}
        </span>
      </div>
    </section>
  );
}
