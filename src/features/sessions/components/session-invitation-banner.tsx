"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { showToast } from "@/components/ui/toast";
import { runAction } from "@/lib/actions/run-action";

import {
  INVITATION_ANSWER_ACTIONS,
  INVITATION_ANSWER_MESSAGE_KEYS,
} from "./invitation-answers";
import { getParticipationFailureMessageKey } from "./session-action-results";

import type {
  InvitationAnswer,
  SessionInvitationBannerProps,
} from "../sessions.types";

/**
 * The top of the session page for an invited user (E07-T04): "**Jonas**
 * invited you. Join?" with **Decline** / **Accept**, as on the Buddies
 * page's request cards, on the New session form's notice color. The page
 * under it is a read-only preview.
 *
 * The clicked button spins until the page has re-rendered (the action's
 * `refresh()`): after Accept it is the member's page, after Decline the
 * page sends them to the Invitations tab. A toast confirms either; an
 * invitation that changed meanwhile says so.
 */
export function SessionInvitationBanner({
  sessionId,
  title,
  inviterName,
}: SessionInvitationBannerProps) {
  const translate = useTranslations();
  const [isPending, startTransition] = useTransition();
  const [pendingAnswer, setPendingAnswer] = useState<InvitationAnswer | null>(
    null,
  );

  const answer = (invitationAnswer: InvitationAnswer) => {
    setPendingAnswer(invitationAnswer);
    startTransition(async () => {
      const result = await runAction(() =>
        INVITATION_ANSWER_ACTIONS[invitationAnswer]({ sessionId }),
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
      showToast(
        translate(INVITATION_ANSWER_MESSAGE_KEYS[invitationAnswer], { title }),
      );
    });
  };

  const isAnswering = (invitationAnswer: InvitationAnswer) =>
    isPending && pendingAnswer === invitationAnswer;

  return (
    <section
      aria-label={translate("sessions.invitation")}
      className="flex flex-col gap-4 rounded-xl bg-primary-soft p-4.5"
    >
      <p className="break-words">
        {inviterName === null
          ? translate("sessions.invitationBannerUnknown")
          : translate.rich("sessions.invitationBanner", {
              name: inviterName,
              person: (chunks) => <span className="font-medium">{chunks}</span>,
            })}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          size="sm"
          aria-label={
            isAnswering("decline")
              ? undefined
              : translate("sessions.declineInvitationTo", { title })
          }
          isLoading={isAnswering("decline")}
          loadingLabel={translate("sessions.decliningInvitation")}
          disabled={isPending && !isAnswering("decline")}
          onClick={() => answer("decline")}
        >
          {translate("sessions.decline")}
        </Button>
        <Button
          size="sm"
          aria-label={
            isAnswering("accept")
              ? undefined
              : translate("sessions.acceptInvitationTo", { title })
          }
          isLoading={isAnswering("accept")}
          loadingLabel={translate("sessions.acceptingInvitation")}
          disabled={isPending && !isAnswering("accept")}
          onClick={() => answer("accept")}
        >
          {translate("sessions.accept")}
        </Button>
      </div>
    </section>
  );
}
