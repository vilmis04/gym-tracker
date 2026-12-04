import { useTranslations } from "next-intl";
import { useMemo } from "react";

import { useFormat } from "@/lib/i18n/format/use-format";

import { getSessionStart } from "../session-start";

import type {
  SessionCompanions,
  SessionInvitation,
  SessionWithCompanions,
} from "../sessions.types";

/**
 * The muted line of a session row (E07-T03), as on the Sessions mock-up:
 * the time and who's coming ("07:30 · with Rūta", "10:00 · 2 invited",
 * "18:05 · Solo"), or for an invitation the time and who invited you
 * ("19:00 · Jonas invited you"). Names are first names, as on the mock-up.
 * `describeCompanions` alone is the session page's desktop "with Jonas and
 * Ona" (E07-T05).
 */
export function useSessionRowDetails() {
  const translate = useTranslations("sessions");
  const format = useFormat();

  return useMemo(() => {
    const describeCompanions = ({ going, invitedCount }: SessionCompanions) => {
      const parts: string[] = [];
      const [first, second] = going.map((user) =>
        getFirstName(user.displayName),
      );
      if (first !== undefined && second !== undefined) {
        const othersCount = going.length - 2;
        parts.push(
          othersCount === 0
            ? translate("companionsTwo", { first, second })
            : translate("companionsMany", { first, second, othersCount }),
        );
      } else if (first !== undefined) {
        parts.push(translate("companionsOne", { first }));
      }
      if (invitedCount > 0) {
        parts.push(translate("companionsInvited", { count: invitedCount }));
      }
      if (parts.length === 0) return translate("companionsNone");
      return parts.join(DETAILS_SEPARATOR);
    };

    return {
      describeCompanions,
      describeSession: (session: SessionWithCompanions) =>
        [
          format.time(getSessionStart(session)),
          describeCompanions(session.companions),
        ].join(DETAILS_SEPARATOR),
      describeInvitation: (invitation: SessionInvitation) =>
        [
          format.time(getSessionStart(invitation)),
          invitation.inviterName === null
            ? translate("invitedByUnknown")
            : translate("invitedBy", {
                name: getFirstName(invitation.inviterName),
              }),
        ].join(DETAILS_SEPARATOR),
    };
  }, [translate, format]);
}

const DETAILS_SEPARATOR = " · ";

// Runs of whitespace between words, e.g. " " in "Jonas Petraitis".
const WHITESPACE_REGEX = /\s+/;

// "Jonas Petraitis" → "Jonas"; a one-word or empty name stays as it is.
const getFirstName = (displayName: string) =>
  displayName.trim().split(WHITESPACE_REGEX)[0] || displayName;
