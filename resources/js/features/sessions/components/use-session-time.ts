import { useMemo } from "react";
import { useTranslations } from "use-intl";

import { useCurrentUser } from "@/components/common/auth/account-context";
import { useFormat } from "@/lib/i18n/format/use-format";

import { SESSION_STATUS_MESSAGE_KEYS } from "./session-messages";
import { useCompanionsText } from "./use-companions-text";
import { useSessionDuration } from "./use-session-duration";

import type { SessionTimeOptions, SessionTimeText } from "../sessions.types";

/**
 * The session page's status texts, following the clock (every 30 s, through
 * useSessionDuration; the page renders only in the browser, so there is no
 * server render to mismatch):
 *
 * - `status`: "Planned · Tuesday 18:00", "Active · 42 min" (since it
 *   started), "Completed · 1 h 5 min" (how long it took), "Locked ·
 *   completed November 17, 2026" (past the edit window, E07-T06),
 *   "Cancelled".
 * - `companions`: who the reader trains with ("with Jonas and Ona"), `null`
 *   when nobody else joined.
 * - `summary`: what **Complete** sums up: "42 min · with Jonas and Ona" or
 *   "42 min · solo" (exercise and set counts come with E08).
 */
export function useSessionTime({
  session,
  isLocked,
}: SessionTimeOptions): SessionTimeText {
  const translate = useTranslations("sessions");
  const format = useFormat();
  const getCompanionsText = useCompanionsText();
  const readerId = useCurrentUser()?.id;
  const { status, scheduledAt, startedAt, completedAt, participants } = session;

  const companions = useMemo(
    () =>
      getCompanionsText(
        participants
          .filter(
            ({ user, inviteStatus }) =>
              inviteStatus === "accepted" && user.id !== readerId,
          )
          .map(({ user }) => user.displayName),
      ),
    [getCompanionsText, participants, readerId],
  );

  const duration = useSessionDuration({ startedAt, completedAt });

  const getStatusDetails = () => {
    if (status === "planned") {
      return [format.weekdayTime(new Date(scheduledAt))];
    }
    if (status === "cancelled" || startedAt === null) return [];
    return [duration];
  };

  const getStatus = () => {
    if (isLocked && completedAt !== null) {
      return translate("lockedStatus", {
        date: format.date(new Date(completedAt)),
      });
    }
    return [
      translate(SESSION_STATUS_MESSAGE_KEYS[status]),
      ...getStatusDetails(),
    ].join(SEPARATOR);
  };

  return {
    status: getStatus(),
    companions,
    summary: [duration, companions ?? translate("solo")].join(SEPARATOR),
  };
}

const SEPARATOR = " · ";
