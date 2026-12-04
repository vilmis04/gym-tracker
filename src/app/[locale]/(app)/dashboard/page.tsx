import { House } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/common/page/page-header";
import { getSectionMetadata } from "@/components/common/page/section-metadata";
import { EmptyState } from "@/components/ui/empty-state";
import { PendingBuddyRequestsLink } from "@/features/buddies/components/pending-buddy-requests-link";
import { countIncomingBuddyRequests } from "@/features/buddies/queries";

export function generateMetadata() {
  return getSectionMetadata("home");
}

/**
 * Home. Still a placeholder (E02-T06) apart from the pending row for buddy
 * requests (E05-T03), which sits at the bottom as on the mock-up; the active
 * session, "Up next" and session invitations come with E07. Rendered per
 * request, so the count is current whenever Home is opened.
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
      <EmptyState
        icon={<House aria-hidden="true" size={20} strokeWidth={1.5} />}
        message={translateSection("emptyState")}
      />
      <PendingBuddyRequestsLink count={buddyRequestCount} />
    </>
  );
}
