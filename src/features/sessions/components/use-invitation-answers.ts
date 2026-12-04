"use client";

import { useTranslations } from "next-intl";
import { useOptimistic, useTransition } from "react";

import { showToast } from "@/components/ui/toast";
import { runAction } from "@/lib/actions/run-action";

import {
  INVITATION_ANSWER_ACTIONS,
  INVITATION_ANSWER_MESSAGE_KEYS,
} from "./invitation-answers";
import { getParticipationFailureMessageKey } from "./session-action-results";

import type {
  AnsweredInvitation,
  InvitationAnswer,
  SessionInvitation,
} from "../sessions.types";

/**
 * Accept / Decline on the Invitations tab (E07-T04), optimistic like the
 * Buddies page's request cards: the invitation disappears at once (so does
 * its count in the tab label) while the Server Action runs in a transition.
 * The action's `refresh()` re-renders the page with the database's lists in
 * the same response (an accepted session joins Upcoming, Home's row
 * updates); on a failure the invitation comes back with a toast.
 */
export function useInvitationAnswers(
  invitations: readonly SessionInvitation[],
) {
  const translate = useTranslations();
  const [, startTransition] = useTransition();
  const [optimisticInvitations, removeInvitation] = useOptimistic(
    invitations,
    (current, answeredSessionId: string) =>
      current.filter(({ id }) => id !== answeredSessionId),
  );

  const answerInvitation = (
    answer: InvitationAnswer,
    { sessionId, title }: AnsweredInvitation,
  ) => {
    startTransition(async () => {
      removeInvitation(sessionId);
      const result = await runAction(() =>
        INVITATION_ANSWER_ACTIONS[answer]({ sessionId }),
      );
      if (!result.ok) {
        showToast(
          translate(
            getParticipationFailureMessageKey(
              result.error,
              "sessions.invitationChanged",
            ),
          ),
        );
        return;
      }
      showToast(translate(INVITATION_ANSWER_MESSAGE_KEYS[answer], { title }));
    });
  };

  return { invitations: optimisticInvitations, answerInvitation };
}
