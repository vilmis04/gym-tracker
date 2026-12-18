import { useLocale } from "use-intl";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { PageHeader } from "@/components/common/page/page-header";
import { SessionOverview } from "@/features/sessions/components/session-overview";
import { useSessionTitles } from "@/features/sessions/components/use-session-titles";
import type { SessionPageProps } from "@/features/sessions/sessions.types";

/**
 * A session's page, where the new session form lands. Minimal for now
 * (title, status, participants); E07-T05 builds the session hub.
 */
export default function SessionPage({ session }: SessionPageProps) {
  const locale = useLocale();
  const { getTitle } = useSessionTitles();

  return (
    <>
      <PageHeader
        title={getTitle(session)}
        backHref={getAppPath(locale, "sessions")}
      />
      <SessionOverview session={session} />
    </>
  );
}
