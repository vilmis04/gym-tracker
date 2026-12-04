import { getLocale, getTranslations } from "next-intl/server";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { PageHeader } from "@/components/common/page/page-header";
import { getBuddiesOverview } from "@/features/buddies/queries";
import { NewSessionForm } from "@/features/sessions/components/new-session-form";
import {
  getActiveSession,
  listRecentLocations,
} from "@/features/sessions/queries";
import { newSessionSearchParamsSchema } from "@/features/sessions/schemas";

import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("sessions");
  return { title: translate("newSession") };
}

/**
 * New session, `/{locale}/sessions/new` (E07-T02), opened from the Sessions
 * page's +, Home's **Start session** and a buddy row on the Buddies page
 * (`?buddy={userId}`, which pre-selects that buddy's chip, but only if they
 * are the user's buddy). The buddies (in the buddy list's order), recent
 * locations and any active session are read at the same time.
 */
export default async function NewSessionPage({
  searchParams,
}: PageProps<"/[locale]/sessions/new">) {
  const [
    { buddy },
    locale,
    translate,
    overview,
    recentLocations,
    activeSession,
  ] = await Promise.all([
    searchParams.then((params) => newSessionSearchParamsSchema.parse(params)),
    getLocale(),
    getTranslations("sessions"),
    getBuddiesOverview(),
    listRecentLocations(),
    getActiveSession(),
  ]);
  const preselectedBuddyId =
    overview.buddies.find((candidate) => candidate.user.id === buddy)?.user
      .id ?? null;

  return (
    <>
      <PageHeader
        title={translate("newSession")}
        backHref={getAppPath(locale, "sessions")}
      />
      <div className="w-full max-w-lg pt-2">
        <NewSessionForm
          buddies={overview.buddies}
          preselectedBuddyId={preselectedBuddyId}
          recentLocations={recentLocations}
          activeSession={activeSession}
        />
      </div>
    </>
  );
}
