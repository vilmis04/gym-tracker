import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/common/page/page-header";
import { getSectionMetadata } from "@/components/common/page/section-metadata";
import { AddBuddyButton } from "@/features/buddies/components/add-buddy-button";
import { BuddiesPageContent } from "@/features/buddies/components/buddies-page-content";
import { getBuddiesOverview } from "@/features/buddies/queries";
import { getCurrentProfile } from "@/lib/profiles/get-current-profile";

export function generateMetadata() {
  return getSectionMetadata("buddies");
}

/**
 * Buddies: the header's round + opens the Add-buddy sheet (E05-T02) with the
 * sent requests (E05-T03) and "Share my invite" (E05-T05, the invite code
 * from the user's own profile); the body has the incoming request cards and
 * the buddy list (E05-T03, E05-T04). The buddy data comes from one read;
 * every buddy action re-renders the page (`refresh()`).
 */
export default async function BuddiesPage() {
  const [translateNav, overview, profile] = await Promise.all([
    getTranslations("nav"),
    getBuddiesOverview(),
    getCurrentProfile(),
  ]);
  const inviteCode = profile?.invite_code ?? null;

  return (
    <>
      <PageHeader
        title={translateNav("buddies")}
        action={
          <AddBuddyButton
            outgoingRequests={overview.outgoingRequests}
            inviteCode={inviteCode}
          />
        }
      />
      <BuddiesPageContent
        incomingRequests={overview.incomingRequests}
        outgoingRequests={overview.outgoingRequests}
        inviteCode={inviteCode}
        buddies={overview.buddies}
      />
    </>
  );
}
