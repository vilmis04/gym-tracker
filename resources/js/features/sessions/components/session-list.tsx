import { Link } from "@inertiajs/react";
import { CalendarPlus, Mail } from "lucide-react";
import { useLocale, useTranslations } from "use-intl";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

import { getNewSessionPath } from "../session-paths";
import { SessionRow } from "./session-row";

import type { SessionListProps } from "../sessions.types";

/**
 * The Upcoming or Invitations tab's list (E07-T03), or its empty state with
 * the next step: **New session** for Upcoming, **Find buddies** for
 * Invitations (buddies are who invite you). E07-T04 adds Accept / Decline
 * beside each invitation; until then **Respond** opens the session.
 */
export function SessionList({ tab, sessions }: SessionListProps) {
  const translate = useTranslations("sessions");
  const locale = useLocale();

  if (sessions.length === 0) {
    return tab === "upcoming" ? (
      <EmptyState
        icon={<CalendarPlus aria-hidden="true" size={20} strokeWidth={1.5} />}
        message={translate("upcomingEmpty")}
        action={
          <Button variant="secondary" asChild>
            <Link href={getNewSessionPath(locale)}>
              {translate("newSession")}
            </Link>
          </Button>
        }
      />
    ) : (
      <EmptyState
        icon={<Mail aria-hidden="true" size={20} strokeWidth={1.5} />}
        message={translate("invitationsEmpty")}
        action={
          <Button variant="secondary" asChild>
            <Link href={getAppPath(locale, "buddies")}>
              {translate("findBuddies")}
            </Link>
          </Button>
        }
      />
    );
  }

  return (
    <ul
      aria-label={
        tab === "upcoming"
          ? translate("upcomingListLabel")
          : translate("invitationsListLabel")
      }
      className="flex flex-col"
    >
      {sessions.map((session) => (
        <SessionRow key={session.id} session={session} tab={tab} />
      ))}
    </ul>
  );
}
