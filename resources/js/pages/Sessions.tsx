import { useTranslations } from "use-intl";

import { PageHeader } from "@/components/common/page/page-header";
import { NewSessionButton } from "@/features/sessions/components/new-session-button";
import { SessionsTabs } from "@/features/sessions/components/sessions-tabs";
import type { SessionsPageProps } from "@/features/sessions/sessions.types";

/**
 * Sessions (E07-T03): the round + for a new session in the header (E07-T02),
 * then the Upcoming, Invitations and History tabs.
 */
export default function SessionsPage({
  tab,
  upcoming,
  invitations,
  history,
}: SessionsPageProps) {
  const translateNav = useTranslations("nav");

  return (
    <>
      <PageHeader
        title={translateNav("sessions")}
        action={<NewSessionButton />}
      />
      <SessionsTabs
        tab={tab}
        upcoming={upcoming}
        invitations={invitations}
        history={history}
      />
    </>
  );
}
