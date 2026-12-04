import { useLocale, useTranslations } from "next-intl";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { PendingCountLink } from "@/components/common/page/pending-count-link";

import type { PendingBuddyRequestsLinkProps } from "../buddies.types";

/**
 * Home's pending row for buddy requests (E05-T03): "2 buddy requests", to
 * the Buddies page where the request cards are. Nothing at 0. Session
 * invitations (E07-T03) have a row of their own next to it.
 */
export function PendingBuddyRequestsLink({
  count,
}: PendingBuddyRequestsLinkProps) {
  const translate = useTranslations("home");
  const locale = useLocale();
  if (count === 0) return null;

  return (
    <PendingCountLink
      href={getAppPath(locale, "buddies")}
      label={translate("buddyRequests", { count })}
    />
  );
}
