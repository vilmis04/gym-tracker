import { router, usePage } from "@inertiajs/react";
import { useLocale, useTranslations } from "use-intl";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { PageHeader } from "@/components/common/page/page-header";
import { isAddBuddyRequested } from "@/features/buddies/buddy-paths";
import { AddBuddyButton } from "@/features/buddies/components/add-buddy-button";
import { BuddiesPageContent } from "@/features/buddies/components/buddies-page-content";

import type { BuddiesPageProps } from "./pages.types";

/**
 * Buddies: the header's round + opens the Add-buddy sheet (E05-T02) with the
 * sent requests (E05-T03) and "Share my invite" (E05-T05); the body has the
 * incoming request cards and the buddy list (E05-T03, E05-T04). Every buddy
 * action reloads the page's props. `?add=1` (Home's onboarding, E07-T07)
 * opens the sheet at once; closing it drops the parameter, so a reload or
 * Back doesn't open it again.
 */
export default function BuddiesPage({
  incomingRequests,
  outgoingRequests,
  buddies,
  inviteCode,
}: BuddiesPageProps) {
  const translateNav = useTranslations("nav");
  const locale = useLocale();
  const { url } = usePage();
  const isAddBuddyOpenAtStart = isAddBuddyRequested(url);

  const closeAddBuddy = () => {
    if (!isAddBuddyOpenAtStart) return;
    router.replace({
      url: getAppPath(locale, "buddies"),
      preserveState: true,
      preserveScroll: true,
    });
  };

  return (
    <>
      <PageHeader
        title={translateNav("buddies")}
        action={
          <AddBuddyButton
            outgoingRequests={outgoingRequests}
            inviteCode={inviteCode}
            isInitiallyOpen={isAddBuddyOpenAtStart}
            onClose={closeAddBuddy}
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
