import { useLocale, useTranslations } from "next-intl";

import { PendingCountLink } from "@/components/common/page/pending-count-link";

import { getSessionsPath } from "../session-paths";

import type { PendingSessionInvitationsLinkProps } from "../sessions.types";

/**
 * Home's pending row for session invitations (E07-T03), the Home mock-up's
 * "2 session invitations": opens the Sessions page's Invitations tab, whose
 * label shows the same count (`countPendingSessionInvitations()`). Nothing
 * at 0.
 */
export function PendingSessionInvitationsLink({
  count,
}: PendingSessionInvitationsLinkProps) {
  const translate = useTranslations("home");
  const locale = useLocale();
  if (count === 0) return null;

  return (
    <PendingCountLink
      href={getSessionsPath(locale, "invitations")}
      label={translate("sessionInvitations", { count })}
    />
  );
}
