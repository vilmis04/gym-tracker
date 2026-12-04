import { CalendarClock, Dumbbell, MapPin } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { PageHeader } from "@/components/common/page/page-header";
import { getSectionMetadata } from "@/components/common/page/section-metadata";
import { EmptyState } from "@/components/ui/empty-state";
import { LeaveSessionButton } from "@/features/sessions/components/leave-session-button";
import { SessionInvitationBanner } from "@/features/sessions/components/session-invitation-banner";
import { SessionParticipantList } from "@/features/sessions/components/session-participant-list";
import { getOwnInviteStatus, getSession } from "@/features/sessions/queries";
import { getSessionsPath } from "@/features/sessions/session-paths";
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
 * status and time, the location and who's coming (the owner also sees who
 * declined or left).
 *
 * E07-T04: an invited user sees it read-only with "Jonas invited you.
 * Join?" and **Decline** / **Accept** on top (while the session is planned
 * or running); a participant who joined (not the owner) can **Leave
 * session** at the bottom. Only accepted and invited participants can open
 * it (RLS). Someone who declined, left or was removed is sent to the
 * Sessions page (the Invitations tab after declining): that is also how the
 * page answers its own refresh after Decline or Leave. Anyone else gets the
 * 404 page.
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
  if (session === null) {
    const inviteStatus = await getOwnInviteStatus(sessionId);
    if (inviteStatus === null) notFound();
    redirect(
      getSessionsPath(
        locale,
        inviteStatus === "declined" ? "invitations" : undefined,
      ),
    );
  }

  const title = getSessionTitle(session, {
    timeZone,
    getDefaultTitle: (weekday) => translate("defaultTitle", { weekday }),
  });
  const isOpen = OPEN_STATUSES.has(session.status);
  const { viewer } = session;
  const when = format.dateTime(
    new Date(session.startedAt ?? session.scheduledAt),
  );

  return (
    <>
      <PageHeader title={title} backHref={getAppPath(locale, "sessions")} />
      <div className="flex w-full max-w-lg flex-col gap-6 pt-2">
        {viewer.inviteStatus === "invited" && isOpen && (
          <SessionInvitationBanner
            sessionId={session.id}
            title={title}
            inviterName={viewer.inviterName}
          />
        )}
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
        {viewer.inviteStatus === "accepted" && !viewer.isOwner && isOpen && (
          <LeaveSessionButton sessionId={session.id} title={title} />
        )}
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

// Invitations can be answered and members can leave while the session is
// planned or running; a finished session is history.
const OPEN_STATUSES: ReadonlySet<SessionStatus> = new Set([
  "planned",
  "active",
]);

const FACT_ICON_PROPS = {
  "aria-hidden": true,
  size: 20,
  strokeWidth: 1.5,
  className: "shrink-0",
} as const;
