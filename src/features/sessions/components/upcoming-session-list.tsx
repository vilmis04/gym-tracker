import { CalendarDays } from "lucide-react";
import { useTranslations } from "next-intl";

import { EmptyState } from "@/components/ui/empty-state";

import { NewSessionButton } from "./new-session-button";
import { SessionRow } from "./session-row";
import { useSessionRowDetails } from "./use-session-row-details";

import type { UpcomingSessionListProps } from "../sessions.types";

/**
 * The Upcoming tab (E07-T03): the active session first with **Continue**,
 * then planned sessions, soonest first (the order of
 * `listUpcomingSessions()`). Empty: "No upcoming sessions…" with **Start
 * session**.
 */
export function UpcomingSessionList({ sessions }: UpcomingSessionListProps) {
  const translate = useTranslations("sessions");
  const { describeSession } = useSessionRowDetails();

  if (sessions.length === 0) {
    return (
      <EmptyState
        icon={<CalendarDays aria-hidden="true" size={20} strokeWidth={1.5} />}
        message={translate("upcomingEmpty")}
        action={<NewSessionButton variant="compact" />}
      />
    );
  }

  return (
    <ul className="flex flex-col">
      {sessions.map((session) => (
        <SessionRow
          key={session.id}
          session={session}
          details={describeSession(session)}
          label={session.status === "active" ? "continue" : undefined}
        />
      ))}
    </ul>
  );
}
