import { router } from "@inertiajs/react";
import { useState } from "react";
import { useLocale, useTranslations } from "use-intl";

import { showToast } from "@/components/ui/toast";
import { errorMessageKey, ErrorCode } from "@/lib/errors";

import { answerSessionInvitation, leaveSession } from "../session-actions";
import { getSessionsPath } from "../session-paths";
import {
  getInvitationFailureMessageKey,
  getOutdatedSessionMessageKey,
} from "./session-action-results";

import type {
  InvitationAnswer,
  SessionParticipationOptions,
} from "../sessions.types";

/**
 * The session page's answers (E07-T04), each confirmed with a toast:
 *
 * - **Accept** reloads the page, which becomes the member's view, and
 *   moves focus to the page's content (the banner is gone).
 * - **Decline** and **Leave** go to the Sessions page (Invitations /
 *   Upcoming), replacing this page in the history: the user can't see the
 *   session any more. So does a leave that finds the user already out.
 * - Other failures say why and reload, so the page shows the current state.
 */
export function useSessionParticipation({
  sessionId,
  title,
  contentRef,
}: SessionParticipationOptions) {
  const translate = useTranslations();
  const locale = useLocale();
  const [pendingAnswer, setPendingAnswer] = useState<InvitationAnswer | null>(
    null,
  );

  const answer = async (invitationAnswer: InvitationAnswer) => {
    setPendingAnswer(invitationAnswer);
    const result = await answerSessionInvitation({
      sessionId,
      answer: invitationAnswer,
    });
    if (!result.ok) {
      showToast(
        translate(
          getInvitationFailureMessageKey(result.error, invitationAnswer),
        ),
      );
      router.reload({ onFinish: () => setPendingAnswer(null) });
      return;
    }
    if (invitationAnswer === "decline") {
      showToast(translate("sessions.invitationDeclined"));
      router.visit(getSessionsPath(locale, "invitations"), { replace: true });
      return;
    }
    showToast(translate("sessions.invitationAccepted", { title }));
    router.reload({
      onFinish: () => {
        setPendingAnswer(null);
        contentRef.current?.focus();
      },
    });
  };

  const leave = async () => {
    const result = await leaveSession({ sessionId });
    if (result.ok || result.error === ErrorCode.NOT_FOUND) {
      showToast(translate("sessions.leftSession", { title }));
      router.visit(getSessionsPath(locale, "upcoming"), { replace: true });
      return;
    }
    showToast(
      translate(
        getOutdatedSessionMessageKey(result.error) ??
          errorMessageKey[result.error],
      ),
    );
    router.reload();
  };

  return { pendingAnswer, answer, leave };
}
