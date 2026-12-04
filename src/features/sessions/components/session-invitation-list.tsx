import { Mail } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

import { SessionRow } from "./session-row";
import { useSessionRowDetails } from "./use-session-row-details";

import type { SessionInvitationListProps } from "../sessions.types";

/**
 * The Invitations tab (E07-T03): pending invitations, newest first, each
 * with who invited you and **Respond**, which opens the session page
 * (E07-T04 adds Accept / Decline). Empty: "No invitations right now…" with
 * a link to the Buddies page (invitations come from buddies).
 */
export function SessionInvitationList({
  invitations,
}: SessionInvitationListProps) {
  const translate = useTranslations("sessions");
  const locale = useLocale();
  const { describeInvitation } = useSessionRowDetails();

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

  return (
    <ul className="flex flex-col">
      {invitations.map((invitation) => (
        <SessionRow
          key={invitation.id}
          session={invitation}
          details={describeInvitation(invitation)}
          label="respond"
        />
      ))}
    </ul>
  );
}
