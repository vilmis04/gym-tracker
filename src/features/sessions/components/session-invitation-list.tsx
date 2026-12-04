import { Mail } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useRef } from "react";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

import { SessionRow } from "./session-row";
import { useSessionRowDetails } from "./use-session-row-details";
import { useSessionTitle } from "./use-session-title";

import type {
  InvitationAnswer,
  SessionInvitationListProps,
  SessionInvitationRowProps,
} from "../sessions.types";

/**
 * The Invitations tab (E07-T03): pending invitations, newest first, each
 * with who invited you; the row opens the session page (a preview with the
 * same answers). Under each row **Decline** / **Accept** (E07-T04), as on
 * the Buddies page's request cards; answering removes the row (the caller
 * does it optimistically) and focus moves to the list, so it isn't lost
 * with the row. Empty: "No invitations right now…" with a link to the
 * Buddies page (invitations come from buddies).
 */
export function SessionInvitationList({
  invitations,
  onAnswer,
}: SessionInvitationListProps) {
  const translate = useTranslations("sessions");
  const locale = useLocale();
  const listRef = useRef<HTMLUListElement>(null);

  if (invitations.length === 0) {
    return (
      <EmptyState
        icon={<Mail aria-hidden="true" size={20} strokeWidth={1.5} />}
        message={translate("invitationsEmpty")}
        action={
          <Button variant="secondary" asChild>
            <Link href={getAppPath(locale, "buddies")}>
              {translate("invitationsEmptyAction")}
            </Link>
          </Button>
        }
      />
    );
  }

  const answerAndKeepFocus: SessionInvitationListProps["onAnswer"] = (
    answer,
    invitation,
  ) => {
    // The row (and the focused button) is about to disappear.
    listRef.current?.focus();
    onAnswer(answer, invitation);
  };

  return (
    <ul ref={listRef} tabIndex={-1} className="flex flex-col outline-none">
      {invitations.map((invitation) => (
        <SessionInvitationRow
          key={invitation.id}
          invitation={invitation}
          onAnswer={answerAndKeepFocus}
        />
      ))}
    </ul>
  );
}

const SessionInvitationRow = ({
  invitation,
  onAnswer,
}: SessionInvitationRowProps) => {
  const translate = useTranslations("sessions");
  const { describeInvitation } = useSessionRowDetails();
  const title = useSessionTitle(invitation);

  const answer = (invitationAnswer: InvitationAnswer) =>
    onAnswer(invitationAnswer, { sessionId: invitation.id, title });

  return (
    <SessionRow
      session={invitation}
      details={describeInvitation(invitation)}
      actions={
        <div className="grid grid-cols-2 gap-2 pb-4">
          <Button
            variant="secondary"
            size="sm"
            aria-label={translate("declineInvitationTo", { title })}
            onClick={() => answer("decline")}
          >
            {translate("decline")}
          </Button>
          <Button
            size="sm"
            aria-label={translate("acceptInvitationTo", { title })}
            onClick={() => answer("accept")}
          >
            {translate("accept")}
          </Button>
        </div>
      }
    />
  );
};
