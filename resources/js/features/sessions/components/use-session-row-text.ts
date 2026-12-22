import { useMemo } from "react";
import { useNow, useTranslations } from "use-intl";

import { useFormat } from "@/lib/i18n/format/use-format";

import { useCompanionsText } from "./use-companions-text";
import { useSessionTitles } from "./use-session-titles";

import type {
  SessionListItem,
  SessionRowText,
  SessionsTab,
} from "../sessions.types";

/**
 * What a Sessions page row shows (E07-T03), as the mock-up's rows: the day
 * ("Today" or the short weekday over the day of the month), the title, one
 * muted line and at most one trailing label.
 *
 * - Upcoming: "07:30 · with Jonas and Ona" (or "solo"), "· 2 invited" while
 *   invitations are unanswered; an active session is labelled **Continue**.
 * - Invitations: "07:30 · Jonas invited you", no label: **Decline** /
 *   **Accept** sit beside the row (E07-T04).
 * - History: "5 exercises · with Jonas" (the reader's own; the time in
 *   their place when they logged none), labelled "2 PR" when some of those
 *   have a personal record (E09-T02); a cancelled session is muted and
 *   labelled "Cancelled".
 *
 * A session's time is when it started, else when it was planned for, as the
 * server orders History.
 */
export function useSessionRowText(): (
  session: SessionListItem,
  tab: SessionsTab,
) => SessionRowText {
  const translate = useTranslations("sessions");
  const translateCount = useTranslations("counts");
  const format = useFormat();
  const { getTitle } = useSessionTitles();
  const getCompanionsText = useCompanionsText();
  const now = useNow();

  return useMemo(() => {
    const today = format.date(now);

    const describePeople = (session: SessionListItem, tab: SessionsTab) => {
      if (tab === "invitations" && session.invitedBy !== null) {
        return [
          translate("invitedYou", { name: session.invitedBy.displayName }),
        ];
      }
      const { companionNames, deletedCompanionCount, invitedCount } = session;
      const hasPendingInvites = tab === "upcoming" && invitedCount > 0;
      const people: string[] = [];
      const companionsText = getCompanionsText(
        companionNames,
        deletedCompanionCount,
      );
      if (companionsText !== null) {
        people.push(companionsText);
      } else if (!hasPendingInvites) {
        people.push(translate("solo"));
      }
      if (hasPendingInvites) {
        people.push(translate("invitedCount", { count: invitedCount }));
      }
      return people;
    };

    const getLabel = (session: SessionListItem, tab: SessionsTab) => {
      if (tab === "invitations") return null;
      if (session.status === "active") {
        return { text: translate("continue"), isAction: true };
      }
      if (session.status === "cancelled") {
        return { text: translate("statusCancelled"), isAction: false };
      }
      const recordCount = session.results?.recordCount ?? 0;
      if (recordCount > 0) {
        return {
          text: translate("recordCount", { count: recordCount }),
          isAction: false,
        };
      }
      return null;
    };

    return (session, tab) => {
      const time = new Date(session.startedAt ?? session.scheduledAt);
      const fullDate = format.date(time);
      const exerciseCount = session.results?.exerciseCount ?? 0;
      const timeOrExercises =
        exerciseCount > 0
          ? translateCount("exercises", { count: exerciseCount })
          : format.time(time);
      return {
        dayLabel:
          fullDate === today ? translate("today") : format.shortWeekday(time),
        dayOfMonth: format.dayOfMonth(time),
        fullDate,
        title: getTitle(session),
        details: [timeOrExercises, ...describePeople(session, tab)].join(
          DETAILS_SEPARATOR,
        ),
        label: getLabel(session, tab),
        isMuted: session.status === "cancelled",
      };
    };
  }, [translate, translateCount, format, getTitle, getCompanionsText, now]);
}

const DETAILS_SEPARATOR = " · ";
