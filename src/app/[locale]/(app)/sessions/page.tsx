import { getTranslations } from "next-intl/server";

import { PageHeader } from "@/components/common/page/page-header";
import { getSectionMetadata } from "@/components/common/page/section-metadata";
import { NewSessionButton } from "@/features/sessions/components/new-session-button";
import { SessionLists } from "@/features/sessions/components/session-lists";
import {
  listSessionHistory,
  listSessionInvitations,
  listUpcomingSessions,
} from "@/features/sessions/queries";
import { sessionsSearchParamsSchema } from "@/features/sessions/schemas";

export function generateMetadata() {
  return getSectionMetadata("sessions");
}

/**
 * Sessions (E07-T03): the header's round **+** (New session, E07-T02) and
 * the Upcoming / Invitations / History tabs, `?tab=` choosing the open one.
 * All three lists are read here in parallel (the Invitations label needs its
 * count anyway); History's later pages load as it scrolls.
 */
export default async function SessionsPage({
  searchParams,
}: PageProps<"/[locale]/sessions">) {
  const [{ tab }, translateNav, upcoming, invitations, history] =
    await Promise.all([
      searchParams.then((params) => sessionsSearchParamsSchema.parse(params)),
      getTranslations("nav"),
      listUpcomingSessions(),
      listSessionInvitations(),
      listSessionHistory(),
    ]);

  return (
    <>
      <PageHeader
        title={translateNav("sessions")}
        action={<NewSessionButton />}
      />
      <SessionLists
        initialTab={tab}
        upcoming={upcoming}
        invitations={invitations}
        history={history}
      />
    </>
  );
}
