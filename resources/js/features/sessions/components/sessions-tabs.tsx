import { router } from "@inertiajs/react";
import { useOptimistic, useRef, useTransition } from "react";
import { useLocale, useTranslations } from "use-intl";
import * as z from "zod/mini";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { showToast } from "@/components/ui/toast";

import { answerSessionInvitation } from "../session-actions";
import { getSessionsPath } from "../session-paths";
import {
  getInvitationFailureMessageKey,
  runInvitationAnswer,
} from "./session-action-results";
import { SessionHistoryList } from "./session-history-list";
import { SessionList } from "./session-list";
import { useSessionTitles } from "./use-session-titles";

import type {
  InvitationAnswer,
  SessionListItem,
  SessionsPageProps,
  SessionsTab,
} from "../sessions.types";

/**
 * The Sessions page's tabs (E07-T03): Upcoming, Invitations (with the
 * number of unanswered invitations: "Invitations · 2"; no badge anywhere
 * else) and History. Every list comes with the page, so switching tabs
 * only rewrites the URL (`?tab=`, replacing the history entry): a reload,
 * a shared link or Back from a session opens the same tab.
 *
 * Answering an invitation is optimistic (E07-T04), as buddy requests are:
 * the row leaves the list and the count at once, focus moves to the tab
 * panel, and the request runs in a transition. Then the two lists reload
 * from the database (an accepted session joins Upcoming); on a failure that
 * brings the row back (rollback) and a toast says what happened.
 */
export function SessionsTabs({
  tab,
  upcoming,
  invitations,
  history,
}: SessionsPageProps) {
  const translate = useTranslations();
  const locale = useLocale();
  const { getTitle } = useSessionTitles();
  const [, startTransition] = useTransition();
  const invitationsPanelRef = useRef<HTMLDivElement>(null);
  const [shownInvitations, hideInvitation] = useOptimistic(
    invitations,
    removeSession,
  );

  const answerInvitation = (
    session: SessionListItem,
    answer: InvitationAnswer,
  ) => {
    // The row (and the pressed button) is about to disappear.
    invitationsPanelRef.current?.focus();
    const title = getTitle(session);
    startTransition(async () => {
      hideInvitation(session.id);
      const result = await runInvitationAnswer(() =>
        answerSessionInvitation({ sessionId: session.id, answer }),
      );
      if (!result.ok) {
        showToast(
          translate(getInvitationFailureMessageKey(result.error, answer)),
        );
        return;
      }
      showToast(translate(ANSWER_MESSAGE_KEYS[answer], { title }));
    });
  };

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
      <TabsList aria-label={translate("sessions.tabsLabel")}>
        <TabsTrigger value={UPCOMING}>
          {translate("sessions.tabUpcoming")}
        </TabsTrigger>
        <TabsTrigger value={INVITATIONS}>
          {shownInvitations.length === 0
            ? translate("sessions.tabInvitations")
            : translate("sessions.tabInvitationsCount", {
                count: shownInvitations.length,
              })}
        </TabsTrigger>
        <TabsTrigger value={HISTORY}>
          {translate("sessions.tabHistory")}
        </TabsTrigger>
      </TabsList>
      <TabsContent value={UPCOMING}>
        <SessionList tab={UPCOMING} sessions={upcoming} />
      </TabsContent>
      <TabsContent ref={invitationsPanelRef} value={INVITATIONS}>
        <SessionList
          tab={INVITATIONS}
          sessions={shownInvitations}
          onAnswer={answerInvitation}
        />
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

const removeSession = (
  sessions: readonly SessionListItem[],
  sessionId: string,
) => sessions.filter(({ id }) => id !== sessionId);

const ANSWER_MESSAGE_KEYS = {
  accept: "sessions.invitationAccepted",
  decline: "sessions.invitationDeclined",
} as const satisfies Record<InvitationAnswer, string>;

// Radix hands the tab back as a string.
const sessionsTabSchema = z.enum([UPCOMING, INVITATIONS, HISTORY]);
