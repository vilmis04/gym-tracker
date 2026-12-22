import { Link } from "@inertiajs/react";
import { useId } from "react";
import { useLocale, useTranslations } from "use-intl";

import { Button } from "@/components/ui/button";

import { getNewSessionPath } from "../session-paths";
import { SessionRow } from "./session-row";

import type { WeekAgendaSectionProps } from "../sessions.types";

/**
 * Desktop Home's week agenda (E09-T05): what is planned for today and the
 * next 6 days as the Sessions page lists it, with invitations among them
 * ("18:30 · Jonas invited you").
 */
export function WeekAgendaSection({ sessions }: WeekAgendaSectionProps) {
  const translate = useTranslations("home");
  const locale = useLocale();
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-1">
      <h2 id={headingId} className="text-sm font-medium text-muted-foreground">
        {translate("agenda")}
      </h2>
      {sessions.length === 0 ? (
        <div className="flex flex-col items-start gap-3 pt-2">
          <p>{translate("agendaEmpty")}</p>
          <Button variant="secondary" asChild>
            <Link href={getNewSessionPath(locale)}>
              {translate("agendaPlan")}
            </Link>
          </Button>
        </div>
      ) : (
        <ul>
          {sessions.map((session) => (
            <SessionRow
              key={session.id}
              session={session}
              tab={session.invitedBy === null ? "upcoming" : "invitations"}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
