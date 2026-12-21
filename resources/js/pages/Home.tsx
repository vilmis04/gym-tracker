import { Link } from "@inertiajs/react";
import { House } from "lucide-react";
import { useLocale, useTranslations } from "use-intl";

import { PageHeader } from "@/components/common/page/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PendingBuddyRequestsLink } from "@/features/buddies/components/pending-buddy-requests-link";
import { getNewSessionPath } from "@/features/sessions/session-paths";

import type { HomePageProps } from "./pages.types";

/**
 * Home. Still a placeholder (E02-T06) apart from the pending row for buddy
 * requests (E05-T03), which sits at the bottom as on the mock-up, and the
 * primary **Start session** (E07-T02) opening the new session form; the
 * active session, "Up next" and session invitations come with E07-T07. The
 * count is read per visit, and reloaded when a buddy connection changes.
 */
export default function HomePage({ pendingBuddyRequestCount }: HomePageProps) {
  const translateNav = useTranslations("nav");
  const translateSection = useTranslations("home");
  const translateSessions = useTranslations("sessions");
  const locale = useLocale();

  return (
    <>
      <PageHeader title={translateNav("home")} />
      <Button size="lg" asChild className="w-full sm:w-auto sm:self-start">
        <Link href={getNewSessionPath(locale)}>
          {translateSessions("startSession")}
        </Link>
      </Button>
      <EmptyState
        icon={<House aria-hidden="true" size={20} strokeWidth={1.5} />}
        message={translateSection("emptyState")}
      />
      <PendingBuddyRequestsLink count={pendingBuddyRequestCount} />
    </>
  );
}
