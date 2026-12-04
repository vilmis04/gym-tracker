import { CalendarClock, Dumbbell, MapPin } from "lucide-react";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { PageHeader } from "@/components/common/page/page-header";
import { getSectionMetadata } from "@/components/common/page/section-metadata";
import { EmptyState } from "@/components/ui/empty-state";
import { SessionParticipantList } from "@/features/sessions/components/session-participant-list";
import { getSession } from "@/features/sessions/queries";
import { getSessionTitle } from "@/features/sessions/session-title";
import type { SessionStatus } from "@/features/sessions/sessions.types";
import { getFormat, getRequestTimeZone } from "@/lib/i18n/format/get-format";

export function generateMetadata() {
  return getSectionMetadata("sessions");
}

/**
 * A session's page, `/{locale}/sessions/{sessionId}`: where the New session
 * form lands (E07-T02). Kept minimal until E07-T05 builds the header actions
 * and E08 the logging: the title (or the default for its weekday), its
 * status and time, the location and who's coming. Only accepted and invited
 * participants can open it (RLS); anyone else gets the 404 page.
 */
export default async function SessionPage({
  params,
}: PageProps<"/[locale]/sessions/[sessionId]">) {
  const { sessionId } = await params;
  const [session, locale, translate, format, timeZone] = await Promise.all([
    getSession(sessionId),
    getLocale(),
    getTranslations("sessions"),
    getFormat(),
    getRequestTimeZone(),
  ]);
  if (session === null) notFound();

  const title = getSessionTitle(session, {
    timeZone,
    getDefaultTitle: (weekday) => translate("defaultTitle", { weekday }),
  });
  const when = format.dateTime(
    new Date(session.startedAt ?? session.scheduledAt),
  );

  return (
    <>
      <PageHeader title={title} backHref={getAppPath(locale, "sessions")} />
      <div className="flex w-full max-w-lg flex-col gap-6 pt-2">
        <ul className="flex flex-col gap-2 text-muted-foreground">
          <li className="flex items-center gap-2.5">
            <CalendarClock {...FACT_ICON_PROPS} />
            {translate("statusLine", {
              status: translate(STATUS_KEYS[session.status]),
              when,
            })}
          </li>
          {session.location !== null && (
            <li className="flex items-center gap-2.5">
              <MapPin {...FACT_ICON_PROPS} />
              <span className="min-w-0 break-words">{session.location}</span>
            </li>
          )}
        </ul>
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">
            {translate("whosComing")}
          </h2>
          <SessionParticipantList participants={session.participants} />
        </section>
        <EmptyState
          icon={<Dumbbell aria-hidden="true" size={20} strokeWidth={1.5} />}
          message={translate("sessionContentPlaceholder")}
        />
      </div>
    </>
  );
}

const STATUS_KEYS = {
  planned: "statusPlanned",
  active: "statusActive",
  completed: "statusCompleted",
  cancelled: "statusCancelled",
} as const satisfies Record<SessionStatus, string>;

const FACT_ICON_PROPS = {
  "aria-hidden": true,
  size: 20,
  strokeWidth: 1.5,
  className: "shrink-0",
} as const;
