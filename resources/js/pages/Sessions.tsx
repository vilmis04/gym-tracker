import { CalendarDays } from "lucide-react";
import { useTranslations } from "use-intl";

import { PageHeader } from "@/components/common/page/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { NewSessionButton } from "@/features/sessions/components/new-session-button";

// Placeholder (E02-T06) apart from the header's round + (E07-T02); the
// list comes with E07-T03.
export default function SessionsPage() {
  const translateNav = useTranslations("nav");
  const translateSection = useTranslations("sessions");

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
