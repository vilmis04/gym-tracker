import { Dumbbell } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { getSectionMetadata } from "@/components/common/page/section-metadata";
import { EmptyState } from "@/components/ui/empty-state";
import { getBuddiesOverview } from "@/features/buddies/queries";
import { SessionCancelledBanner } from "@/features/sessions/components/session-cancelled-banner";
import { SessionHeader } from "@/features/sessions/components/session-header";
import { SessionInvitationBanner } from "@/features/sessions/components/session-invitation-banner";
import { SessionSummary } from "@/features/sessions/components/session-summary";
import { StartSessionButton } from "@/features/sessions/components/start-session-button";
import {
  getOwnInviteStatus,
  getSession,
  listRecentLocations,
} from "@/features/sessions/queries";
import { getSessionPrimaryAction } from "@/features/sessions/session-actions";
import { getSessionsPath } from "@/features/sessions/session-paths";
import { getSessionTitle } from "@/features/sessions/session-title";
import { getRequestTimeZone } from "@/lib/i18n/format/get-format";

export function generateMetadata() {
  return getSectionMetadata("sessions");
}

/**
 * A session's page, `/{locale}/sessions/{sessionId}`: the hub of a workout
 * (E07-T05). The header has the title, the status ("Active · 42 min") and
 * the actions (`SessionHeader`: desktop's Start / Complete button, the ⋯
 * menu with the details sheet, the owner's edit / invite / remove / cancel,
 * complete, reopen and leave). Under it: the invitation banner for invited
 * users (E07-T04, planned / running sessions), the cancelled banner (a
 * cancelled session is read-only), **Start session** on phones for a
 * planned session, a completed session's summary (until E09-T02's summary
 * screen), and the exercises placeholder (E08). A session past its 7-day
 * edit window is locked (E07-T06, `isEditable`): "Locked · completed
 * {date}" in the header, no edit controls, no Reopen.
 *
 * Only accepted and invited participants can open it (RLS). Someone who
 * declined, left or was removed is sent to the Sessions page (the
 * Invitations tab after declining): that is also how the page answers its
 * own refresh after Decline or Leave. Anyone else gets the 404 page. The
 * owner's buddies and recent locations are read only when they can invite
 * or edit.
 */
export default async function SessionPage({
  params,
}: PageProps<"/[locale]/sessions/[sessionId]">) {
  const { sessionId } = await params;
  const [session, locale, translate, timeZone] = await Promise.all([
    getSession(sessionId),
    getLocale(),
    getTranslations("sessions"),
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

  const { viewer, status } = session;
  const isOpen = status === "planned" || status === "active";
  const canEditDetails = viewer.isOwner && session.isEditable;
  const [buddies, recentLocations] = await Promise.all([
    viewer.isOwner && isOpen
      ? getBuddiesOverview().then((overview) => overview.buddies)
      : [],
    canEditDetails ? listRecentLocations() : [],
  ]);
  // The banner's buttons and toasts name it like the header does.
  const title = getSessionTitle(session, {
    timeZone,
    getDefaultTitle: (weekday) => translate("defaultTitle", { weekday }),
  });

  return (
    <>
      <SessionHeader
        session={session}
        buddies={buddies}
        recentLocations={recentLocations}
        backHref={getAppPath(locale, "sessions")}
      />
      <div className="flex w-full max-w-2xl flex-col gap-6 pt-2">
        {viewer.inviteStatus === "invited" && isOpen && (
          <SessionInvitationBanner
            sessionId={session.id}
            title={title}
            inviterName={viewer.inviterName}
          />
        )}
        {status === "cancelled" && <SessionCancelledBanner />}
        {getSessionPrimaryAction(session) === "start" && (
          <StartSessionButton
            sessionId={session.id}
            title={title}
            size="lg"
            className="w-full lg:hidden"
          />
        )}
        {status === "completed" && <SessionSummary session={session} />}
        <EmptyState
          icon={<Dumbbell aria-hidden="true" size={20} strokeWidth={1.5} />}
          message={translate("sessionContentPlaceholder")}
        />
      </div>
    </>
  );
}
