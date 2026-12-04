import { House } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/common/page/page-header";
import { getSectionMetadata } from "@/components/common/page/section-metadata";
import { EmptyState } from "@/components/ui/empty-state";
import { PendingBuddyRequestsLink } from "@/features/buddies/components/pending-buddy-requests-link";
import { countIncomingBuddyRequests } from "@/features/buddies/queries";
import { NewSessionButton } from "@/features/sessions/components/new-session-button";
import { PendingSessionInvitationsLink } from "@/features/sessions/components/pending-session-invitations-link";
import { countPendingSessionInvitations } from "@/features/sessions/queries";

export function generateMetadata() {
  return getSectionMetadata("home");
}

/**
 * Home. Still a placeholder (E02-T06) apart from **Start session** at the
 * top (E07-T02: the New session form; E07-T07 shows the active session's
 * Continue card in its place) and the pending row for buddy requests
 * (E05-T03) and session invitations (E07-T03: the count of the Sessions
 * page's Invitations tab, opening it), which sit at the bottom as on the
 * mock-up; "Up next" comes with E07-T07. Rendered per request, so the counts
 * are current whenever Home is opened.
 */
export default async function HomePage() {
  const [
    translateNav,
    translateSection,
    buddyRequestCount,
    sessionInvitationCount,
  ] = await Promise.all([
    getTranslations("nav"),
    getTranslations("home"),
    countIncomingBuddyRequests(),
    countPendingSessionInvitations(),
  ]);

  return (
    <>
      <PageHeader title={translateNav("home")} />
      <NewSessionButton variant="labelled" />
      <EmptyState
        icon={<House aria-hidden="true" size={20} strokeWidth={1.5} />}
        message={translateSection("emptyState")}
      />
      {/* Each row hides itself at 0; together they're one group of rows. */}
      <div className="flex flex-col gap-3 empty:hidden">
        <PendingSessionInvitationsLink count={sessionInvitationCount} />
        <PendingBuddyRequestsLink count={buddyRequestCount} />
      </div>
    </>
  );
}
