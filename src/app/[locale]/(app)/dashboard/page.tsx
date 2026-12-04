import { House } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/common/page/page-header";
import { getSectionMetadata } from "@/components/common/page/section-metadata";
import { EmptyState } from "@/components/ui/empty-state";
import { PendingBuddyRequestsLink } from "@/features/buddies/components/pending-buddy-requests-link";
import { countIncomingBuddyRequests } from "@/features/buddies/queries";
import { NewSessionButton } from "@/features/sessions/components/new-session-button";

export function generateMetadata() {
  return getSectionMetadata("home");
}

/**
 * Home. Still a placeholder (E02-T06) apart from **Start session** at the
 * top (E07-T02: the New session form; E07-T07 shows the active session's
 * Continue card in its place) and the pending row for buddy requests
 * (E05-T03), which sits at the bottom as on the mock-up; "Up next" and
 * session invitations come with E07-T07. Rendered per request, so the count
 * is current whenever Home is opened.
 */
export default async function HomePage() {
  const [translateNav, translateSection, buddyRequestCount] = await Promise.all(
    [
      getTranslations("nav"),
      getTranslations("home"),
      countIncomingBuddyRequests(),
    ],
  );

  return (
    <>
      <PageHeader title={translateNav("home")} />
      <NewSessionButton variant="labelled" />
      <EmptyState
        icon={<House aria-hidden="true" size={20} strokeWidth={1.5} />}
        message={translateSection("emptyState")}
      />
      <PendingBuddyRequestsLink count={buddyRequestCount} />
    </>
  );
}
