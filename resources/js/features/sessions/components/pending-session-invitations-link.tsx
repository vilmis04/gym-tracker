import { useLocale, useTranslations } from "use-intl";

import { PendingLink } from "@/components/common/page/pending-link";

import { getSessionsPath } from "../session-paths";

import type { PendingSessionInvitationsLinkProps } from "../sessions.types";

/**
 * Home's pending row for session invitations (E07-T07): "2 session
 * invitations", to the Sessions page's Invitations tab, which lists the same
 * invitations. Nothing at 0.
 */
export function PendingSessionInvitationsLink({
  count,
}: PendingSessionInvitationsLinkProps) {
  const translate = useTranslations("home");
  const locale = useLocale();
  if (count === 0) return null;

  return (
    <PendingLink
      href={getSessionsPath(locale, "invitations")}
      label={translate("sessionInvitations", { count })}
    />
  );
}
