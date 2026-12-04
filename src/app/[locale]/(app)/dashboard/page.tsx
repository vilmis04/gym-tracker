import { getLocale, getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/common/page/page-header";
import { getSectionMetadata } from "@/components/common/page/section-metadata";
import { PendingBuddyRequestsLink } from "@/features/buddies/components/pending-buddy-requests-link";
import {
  countBuddies,
  countIncomingBuddyRequests,
} from "@/features/buddies/queries";
import { OnboardingStepList } from "@/features/home/components/onboarding-step-list";
import { getOnboardingSteps } from "@/features/home/onboarding-steps";
import { ActiveSessionCard } from "@/features/sessions/components/active-session-card";
import { NewSessionButton } from "@/features/sessions/components/new-session-button";
import { PendingSessionInvitationsLink } from "@/features/sessions/components/pending-session-invitations-link";
import { UpNextSession } from "@/features/sessions/components/up-next-session";
import {
  countCompletedSessions,
  countPendingSessionInvitations,
  listUpcomingSessions,
} from "@/features/sessions/queries";

export function generateMetadata() {
  return getSectionMetadata("home");
}

/**
 * Home (E07-T07), kept short: the active session's card with **Continue**
 * (else **Start session**), "Up next" (the soonest planned session), a new
 * user's "Get started" steps, and the pending rows for session invitations
 * and buddy requests at the bottom, as on the mock-up. Sections show only
 * when they have something. Rendered per request; every read starts at
 * once (`Promise.all`), so the page waits for the slowest one, and the
 * active card and Up next share `listUpcomingSessions()` with the Sessions
 * page, as the rows share their counts with the pages they open.
 */
export default async function HomePage() {
  const [
    locale,
    translateNav,
    upcomingSessions,
    sessionInvitationCount,
    buddyRequestCount,
    buddyCount,
    completedSessionCount,
  ] = await Promise.all([
    getLocale(),
    getTranslations("nav"),
    listUpcomingSessions(),
    countPendingSessionInvitations(),
    countIncomingBuddyRequests(),
    countBuddies(),
    countCompletedSessions(),
  ]);

  // Active sessions come first, then planned ones soonest first.
  const activeSession =
    upcomingSessions.find(({ status }) => status === "active") ?? null;
  const nextPlannedSession =
    upcomingSessions.find(({ status }) => status === "planned") ?? null;
  const onboardingSteps = getOnboardingSteps(locale, {
    buddyCount,
    completedSessionCount,
    activeSessionId: activeSession?.id ?? null,
  });

  return (
    <>
      <PageHeader title={translateNav("home")} />
      <div className="flex max-w-2xl flex-col gap-7">
        {activeSession === null ? (
          <NewSessionButton variant="labelled" />
        ) : (
          <ActiveSessionCard session={activeSession} />
        )}
        {nextPlannedSession !== null && (
          <UpNextSession session={nextPlannedSession} />
        )}
        {onboardingSteps !== null && (
          <OnboardingStepList steps={onboardingSteps} />
        )}
        {/* Each row hides itself at 0; together they're one group of rows. */}
        <div className="flex flex-col gap-3 empty:hidden">
          <PendingSessionInvitationsLink count={sessionInvitationCount} />
          <PendingBuddyRequestsLink count={buddyRequestCount} />
        </div>
      </div>
    </>
  );
}
