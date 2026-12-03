import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/common/page/page-header";
import { getSectionMetadata } from "@/components/common/page/section-metadata";
import { AddBuddyButton } from "@/features/buddies/components/add-buddy-button";
import { BuddiesPageContent } from "@/features/buddies/components/buddies-page-content";
import { getBuddiesOverview } from "@/features/buddies/queries";

export function generateMetadata() {
  return getSectionMetadata("buddies");
}

/**
 * Buddies: the header's round + opens the Add-buddy sheet (E05-T02) with the
 * sent requests (E05-T03); the body has the incoming request cards and the
 * buddy list (E05-T03, E05-T04). All of it comes from
 * one read; every buddy action re-renders the page (`refresh()`).
 */
export default async function BuddiesPage() {
  const [translateNav, overview] = await Promise.all([
    getTranslations("nav"),
    getBuddiesOverview(),
  ]);

  return (
    <>
      <PageHeader
        title={translateNav("buddies")}
        action={<AddBuddyButton outgoingRequests={overview.outgoingRequests} />}
      />
      <BuddiesPageContent
        incomingRequests={overview.incomingRequests}
        outgoingRequests={overview.outgoingRequests}
        buddies={overview.buddies}
      />
    </>
  );
}
