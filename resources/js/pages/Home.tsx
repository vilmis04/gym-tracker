import { Link } from "@inertiajs/react";
import { useLocale, useTranslations } from "use-intl";

import { PageHeader } from "@/components/common/page/page-header";
import { Button } from "@/components/ui/button";
import { PendingBuddyRequestsLink } from "@/features/buddies/components/pending-buddy-requests-link";
import { OnboardingSteps } from "@/features/home/components/onboarding-steps";
import { ActiveSessionCard } from "@/features/sessions/components/active-session-card";
import { LastSessionSection } from "@/features/sessions/components/last-session-section";
import { PendingSessionInvitationsLink } from "@/features/sessions/components/pending-session-invitations-link";
import { UpNextSection } from "@/features/sessions/components/up-next-section";
import { getNewSessionPath } from "@/features/sessions/session-paths";

import type { HomePageProps } from "./pages.types";

/**
 * Home (E07-T07), short on purpose; each section shows only when relevant:
 *
 * 1. The active session card with **Continue**, else a primary **Start
 *    session** in its place.
 * 2. For new users (no completed session yet), the onboarding steps.
 * 3. **Up next**: the next planned session.
 * 4. **Last session**: the latest completed one, to its summary (E09-T02).
 * 5. The pending rows: session invitations (to Sessions › Invitations) and
 *    buddy requests (to Buddies), one row per kind, at the bottom as on the
 *    mock-up.
 *
 * Everything comes in the page's props (one query per section, loaded in
 * parallel); Home makes no requests of its own. Older sessions are in
 * Sessions › History. Desktop Home's month stats, activity heatmap and week
 * agenda come with E09-T05, between the active session and Up next.
 */
export default function HomePage({
  activeSession,
  upNextSession,
  lastSession,
  pendingSessionInvitationCount,
  pendingBuddyRequestCount,
  onboarding,
}: HomePageProps) {
  const translateNav = useTranslations("nav");
  const translateSessions = useTranslations("sessions");
  const locale = useLocale();
  const hasPendingItems =
    pendingSessionInvitationCount > 0 || pendingBuddyRequestCount > 0;

  return (
    <>
      <PageHeader title={translateNav("home")} />
      {activeSession === null ? (
        <Button size="lg" asChild className="w-full sm:w-auto sm:self-start">
          <Link href={getNewSessionPath(locale)}>
            {translateSessions("startSession")}
          </Link>
        </Button>
      ) : (
        <ActiveSessionCard session={activeSession} />
      )}
      {onboarding !== null && (
        <OnboardingSteps
          progress={onboarding}
          activeSessionId={activeSession?.id ?? null}
        />
      )}
      {upNextSession !== null && <UpNextSection session={upNextSession} />}
      {lastSession !== null && <LastSessionSection session={lastSession} />}
      {hasPendingItems && (
        <div className="flex flex-col gap-3">
          <PendingSessionInvitationsLink
            count={pendingSessionInvitationCount}
          />
          <PendingBuddyRequestsLink count={pendingBuddyRequestCount} />
        </div>
      )}
    </>
  );
}
