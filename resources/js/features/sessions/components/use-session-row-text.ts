import { useMemo } from "react";
import { useLocale, useNow, useTranslations } from "use-intl";

import { useFormat } from "@/lib/i18n/format/use-format";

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
 * - Invitations: "07:30 · Jonas invited you", labelled **Respond**.
 * - History: "18:05 · with Jonas" (exercises and PR counts come with
 *   E08 / E09); a cancelled session is muted and labelled "Cancelled".
 *
 * A session's time is when it started, else when it was planned for, as the
 * server orders History.
 */
export function useSessionRowText(): (
  session: SessionListItem,
  tab: SessionsTab,
) => SessionRowText {
  const translate = useTranslations("sessions");
  const format = useFormat();
  const { getTitle } = useSessionTitles();
  const locale = useLocale();
  const now = useNow();

  return useMemo(() => {
    const listFormat = new Intl.ListFormat(locale, { type: "conjunction" });
    const today = format.date(now);

    const describePeople = (session: SessionListItem, tab: SessionsTab) => {
      if (tab === "invitations" && session.invitedBy !== null) {
        return [
          translate("invitedYou", { name: session.invitedBy.displayName }),
        ];
      }
      const { companionNames, invitedCount } = session;
      const hasPendingInvites = tab === "upcoming" && invitedCount > 0;
      const people: string[] = [];
      if (companionNames.length > 0) {
        people.push(
          translate("withCompanions", {
            names: listFormat.format(shortenNames(companionNames)),
          }),
        );
      } else if (!hasPendingInvites) {
        people.push(translate("solo"));
      }
      if (hasPendingInvites) {
        people.push(translate("invitedCount", { count: invitedCount }));
      }
      return people;
    };

    const shortenNames = (names: readonly string[]) => {
      if (names.length <= COMPANION_NAMES_SHOWN_MAX) return names;
      const shownCount = COMPANION_NAMES_SHOWN_MAX - 1;
      return [
        ...names.slice(0, shownCount),
        translate("moreCompanions", { count: names.length - shownCount }),
      ];
    };

    const getLabel = (session: SessionListItem, tab: SessionsTab) => {
      if (tab === "invitations") {
        return { text: translate("respond"), isAction: true };
      }
      if (session.status === "active") {
        return { text: translate("continue"), isAction: true };
      }
      if (session.status === "cancelled") {
        return { text: translate("statusCancelled"), isAction: false };
      }
      return null;
    };

    return (session, tab) => {
      const time = new Date(session.startedAt ?? session.scheduledAt);
      const fullDate = format.date(time);
      return {
        dayLabel:
          fullDate === today ? translate("today") : format.shortWeekday(time),
        dayOfMonth: format.dayOfMonth(time),
        fullDate,
        title: getTitle(session),
        details: [format.time(time), ...describePeople(session, tab)].join(
          DETAILS_SEPARATOR,
        ),
        label: getLabel(session, tab),
        isMuted: session.status === "cancelled",
      };
    };
  }, [translate, format, getTitle, locale, now]);
}

// "with Jonas, Ona and 3 more": two names and the rest counted.
const COMPANION_NAMES_SHOWN_MAX = 3;

const DETAILS_SEPARATOR = " · ";
