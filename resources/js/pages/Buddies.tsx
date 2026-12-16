import { useTranslations } from "use-intl";

import { PageHeader } from "@/components/common/page/page-header";
import { AddBuddyButton } from "@/features/buddies/components/add-buddy-button";
import { BuddiesPageContent } from "@/features/buddies/components/buddies-page-content";

import type { BuddiesPageProps } from "./pages.types";

/**
 * Buddies: the header's round + opens the Add-buddy sheet (E05-T02) with the
 * sent requests (E05-T03) and "Share my invite" (E05-T05); the body has the
 * incoming request cards and the buddy list (E05-T03, E05-T04). Every buddy
 * action reloads the page's props.
 */
export default function BuddiesPage({
  incomingRequests,
  outgoingRequests,
  buddies,
  inviteCode,
}: BuddiesPageProps) {
  const translateNav = useTranslations("nav");

  return (
    <>
      <PageHeader
        title={translateNav("buddies")}
        action={
          <AddBuddyButton
            outgoingRequests={outgoingRequests}
            inviteCode={inviteCode}
          />
        }
      />
      <BuddiesPageContent
        incomingRequests={incomingRequests}
        outgoingRequests={outgoingRequests}
        inviteCode={inviteCode}
        buddies={buddies}
      />
    </>
  );
}
