import { Link } from "@inertiajs/react";
import { useLocale, useTranslations } from "use-intl";

import { PageHeader } from "@/components/common/page/page-header";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/components/ui/use-media-query";
import { PendingBuddyRequestsLink } from "@/features/buddies/components/pending-buddy-requests-link";
import { OnboardingSteps } from "@/features/home/components/onboarding-steps";
import { InstallHint } from "@/features/install-hint/components/install-hint";
import { ActivityHeatmap } from "@/features/progress/components/activity-heatmap";
import { TrainingNumbers } from "@/features/progress/components/training-numbers";
import { ActiveSessionCard } from "@/features/sessions/components/active-session-card";
import { LastSessionSection } from "@/features/sessions/components/last-session-section";
import { PendingSessionInvitationsLink } from "@/features/sessions/components/pending-session-invitations-link";
import { UpNextSection } from "@/features/sessions/components/up-next-section";
import { WeekAgendaSection } from "@/features/sessions/components/week-agenda-section";
import { getNewSessionPath } from "@/features/sessions/session-paths";

import type { HomePageProps } from "./pages.types";

/**
 * Home (E07-T07), short on purpose; each section shows only when relevant:
 *
 * 1. The active session card with **Continue**, else a primary **Start
 *    session** in its place.
 * 2. For new users (no completed session yet), the onboarding steps.
 * 3. On desktop (E09-T05), once a session has started: this month's numbers,
 *    the activity heatmap and the agenda of the next 7 days.
 * 4. **Up next**: the next planned session, unless the agenda has it.
 * 5. **Last session**: the latest completed one, to its summary (E09-T02).
 * 6. The pending rows: session invitations (to Sessions › Invitations) and
 *    buddy requests (to Buddies), one row per kind, at the bottom as on the
 *    mock-up.
 * 7. On a phone, once, after the second completed session: the hint to add
 *    the app to the home screen (E10-T06).
 *
 * Everything comes in the page's props (one query per section, loaded in
 * parallel); Home makes no requests of its own. Older sessions are in
 * Sessions › History.
 */
export default function HomePage({
  activeSession,
  upNextSession,
  lastSession,
  trainingOverview,
  agenda,
  pendingSessionInvitationCount,
  pendingBuddyRequestCount,
  onboarding,
  isInstallHintDue,
}: HomePageProps) {
  const translateNav = useTranslations("nav");
  const translateSessions = useTranslations("sessions");
  const locale = useLocale();
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const hasAgenda =
    isDesktop && (agenda.length > 0 || trainingOverview !== null);
  const isUpNextInAgenda =
    hasAgenda && agenda.some(({ id }) => id === upNextSession?.id);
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
      {isDesktop && trainingOverview !== null && (
        <TrainingNumbers overview={trainingOverview} />
      )}
      {hasAgenda && (
        <div className="flex flex-col gap-9 xl:flex-row xl:gap-12">
          {trainingOverview !== null && (
            <div className="min-w-0 flex-1">
              <ActivityHeatmap calendar={trainingOverview.calendar} />
            </div>
          )}
          <div className="xl:w-70 xl:shrink-0">
            <WeekAgendaSection sessions={agenda} />
          </div>
        </div>
      )}
      {upNextSession !== null && !isUpNextInAgenda && (
        <UpNextSection session={upNextSession} />
      )}
      {lastSession !== null && <LastSessionSection session={lastSession} />}
      {hasPendingItems && (
        <div className="flex flex-col gap-3">
          <PendingSessionInvitationsLink
            count={pendingSessionInvitationCount}
          />
          <PendingBuddyRequestsLink count={pendingBuddyRequestCount} />
        </div>
      )}
      <InstallHint isDue={isInstallHintDue} />
    </>
  );
}
