import { useLocale, useTranslations } from "use-intl";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { PageHeader } from "@/components/common/page/page-header";
import { NewSessionForm } from "@/features/sessions/components/new-session-form";
import type { SessionNewPageProps } from "@/features/sessions/sessions.types";

/**
 * The new session form (E07-T02), opened from Home, the Sessions page's
 * round + and a buddy's row ("Start session with…", `?buddy=`).
 */
export default function SessionNewPage({
  buddies,
  preselectedBuddyId,
  recentLocations,
  activeSession,
}: SessionNewPageProps) {
  const translate = useTranslations("sessions");
  const locale = useLocale();

  return (
    <>
      <PageHeader
        title={translate("newSession")}
        backHref={getAppPath(locale, "sessions")}
      />
      <NewSessionForm
        buddies={buddies}
        preselectedBuddyId={preselectedBuddyId}
        recentLocations={recentLocations}
        activeSession={activeSession}
      />
    </>
  );
}
