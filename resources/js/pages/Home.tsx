import { House } from "lucide-react";
import { useTranslations } from "use-intl";

import { PageHeader } from "@/components/common/page/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { PendingBuddyRequestsLink } from "@/features/buddies/components/pending-buddy-requests-link";

import type { HomePageProps } from "./pages.types";

/**
 * Home. Still a placeholder (E02-T06) apart from the pending row for buddy
 * requests (E05-T03), which sits at the bottom as on the mock-up; the active
 * session, "Up next" and session invitations come with E07. The count is
 * read per visit, and reloaded when a buddy connection changes.
 */
export default function HomePage({ pendingBuddyRequestCount }: HomePageProps) {
  const translateNav = useTranslations("nav");
  const translateSection = useTranslations("home");

  return (
    <>
      <PageHeader title={translateNav("home")} />
      <EmptyState
        icon={<House aria-hidden="true" size={20} strokeWidth={1.5} />}
        message={translateSection("emptyState")}
      />
      <PendingBuddyRequestsLink count={pendingBuddyRequestCount} />
    </>
  );
}
