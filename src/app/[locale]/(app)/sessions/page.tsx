import { CalendarDays } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/common/page/page-header";
import { getSectionMetadata } from "@/components/common/page/section-metadata";
import { EmptyState } from "@/components/ui/empty-state";
import { NewSessionButton } from "@/features/sessions/components/new-session-button";

export function generateMetadata() {
  return getSectionMetadata("sessions");
}

/**
 * Sessions. Still a placeholder (E02-T06) apart from the header's round +
 * (E07-T02), which opens the New session form; the Upcoming / Invitations /
 * History tabs come with E07-T03.
 */
export default async function SessionsPage() {
  const [translateNav, translateSection] = await Promise.all([
    getTranslations("nav"),
    getTranslations("sessions"),
  ]);

  return (
    <>
      <PageHeader
        title={translateNav("sessions")}
        action={<NewSessionButton />}
      />
      <EmptyState
        icon={<CalendarDays aria-hidden="true" size={20} strokeWidth={1.5} />}
        message={translateSection("emptyState")}
      />
    </>
  );
}
