import { router } from "@inertiajs/react";
import { useLocale, useTranslations } from "use-intl";
import { z } from "zod";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { getSessionsPath } from "../session-paths";
import { SessionHistoryList } from "./session-history-list";
import { SessionList } from "./session-list";

import type { SessionsPageProps, SessionsTab } from "../sessions.types";

/**
 * The Sessions page's tabs (E07-T03): Upcoming, Invitations (with the
 * number of unanswered invitations: "Invitations · 2"; no badge anywhere
 * else) and History. Every list comes with the page, so switching tabs
 * only rewrites the URL (`?tab=`, replacing the history entry): a reload,
 * a shared link or Back from a session opens the same tab.
 */
export function SessionsTabs({
  tab,
  upcoming,
  invitations,
  history,
}: SessionsPageProps) {
  const translate = useTranslations("sessions");
  const locale = useLocale();

  const openTab = (value: string) => {
    const nextTab = sessionsTabSchema.parse(value);
    router.replace({
      url: getSessionsPath(locale, nextTab),
      props: (props) => ({ ...props, tab: nextTab }),
      preserveState: true,
      preserveScroll: true,
    });
  };

  return (
    <Tabs value={tab} onValueChange={openTab}>
      <TabsList aria-label={translate("tabsLabel")}>
        <TabsTrigger value={UPCOMING}>{translate("tabUpcoming")}</TabsTrigger>
        <TabsTrigger value={INVITATIONS}>
          {invitations.length === 0
            ? translate("tabInvitations")
            : translate("tabInvitationsCount", { count: invitations.length })}
        </TabsTrigger>
        <TabsTrigger value={HISTORY}>{translate("tabHistory")}</TabsTrigger>
      </TabsList>
      <TabsContent value={UPCOMING}>
        <SessionList tab={UPCOMING} sessions={upcoming} />
      </TabsContent>
      <TabsContent value={INVITATIONS}>
        <SessionList tab={INVITATIONS} sessions={invitations} />
      </TabsContent>
      <TabsContent value={HISTORY}>
        <SessionHistoryList sessions={history.data} />
      </TabsContent>
    </Tabs>
  );
}

const UPCOMING = "upcoming" satisfies SessionsTab;
const INVITATIONS = "invitations" satisfies SessionsTab;
const HISTORY = "history" satisfies SessionsTab;

// Radix hands the tab back as a string.
const sessionsTabSchema = z.enum([UPCOMING, INVITATIONS, HISTORY]);
