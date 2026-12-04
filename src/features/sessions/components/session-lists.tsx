"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { sessionListTabSchema } from "../schemas";
import { DEFAULT_SESSION_LIST_TAB } from "../session-list-tabs";
import { SessionHistoryList } from "./session-history-list";
import { SessionInvitationList } from "./session-invitation-list";
import { UpcomingSessionList } from "./upcoming-session-list";
import { useInvitationAnswers } from "./use-invitation-answers";

import type { SessionListsProps, SessionListTab } from "../sessions.types";

/**
 * The Sessions page's tabs (E07-T03), as on the Sessions mock-up:
 * **Upcoming**, **Invitations · 2** (the pending count in the label, no
 * badge; answering an invitation lowers it at once, E07-T04) and
 * **History**. The open tab is in the URL (`?tab=invitations`,
 * none for Upcoming), so it can be linked to (Home's pending row) and
 * survives a reload or a language switch; switching tabs replaces the URL
 * without a server round trip. Every panel stays mounted (hidden when
 * inactive), so History keeps its loaded pages. At most 672 px wide, so a
 * row's trailing label stays near its title on desktop.
 */
export function SessionLists({
  initialTab,
  upcoming,
  invitations,
  history,
}: SessionListsProps) {
  const translate = useTranslations("sessions");
  const [tab, setTab] = useState(initialTab);
  const { invitations: shownInvitations, answerInvitation } =
    useInvitationAnswers(invitations);

  const openTab = (value: string) => {
    const parsedTab = sessionListTabSchema.safeParse(value);
    if (!parsedTab.success) return;
    setTab(parsedTab.data);
    window.history.replaceState(null, "", getTabUrl(parsedTab.data));
  };

  return (
    <Tabs value={tab} onValueChange={openTab} className="w-full max-w-2xl">
      <TabsList aria-label={translate("listTabs")}>
        <TabsTrigger value="upcoming">{translate("tabUpcoming")}</TabsTrigger>
        <TabsTrigger value="invitations">
          {translate("tabInvitations", { count: shownInvitations.length })}
        </TabsTrigger>
        <TabsTrigger value="history">{translate("tabHistory")}</TabsTrigger>
      </TabsList>
      <TabsContent value="upcoming" forceMount hidden={tab !== "upcoming"}>
        <UpcomingSessionList sessions={upcoming} />
      </TabsContent>
      <TabsContent
        value="invitations"
        forceMount
        hidden={tab !== "invitations"}
      >
        <SessionInvitationList
          invitations={shownInvitations}
          onAnswer={answerInvitation}
        />
      </TabsContent>
      <TabsContent value="history" forceMount hidden={tab !== "history"}>
        <SessionHistoryList firstPage={history} />
      </TabsContent>
    </Tabs>
  );
}

// The current URL with `tab` set (Upcoming: removed), other query kept.
const getTabUrl = (tab: SessionListTab) => {
  const url = new URL(window.location.href);
  if (tab === DEFAULT_SESSION_LIST_TAB) url.searchParams.delete(TAB_PARAM);
  else url.searchParams.set(TAB_PARAM, tab);
  return url;
};

const TAB_PARAM = "tab";
