import { useLocale, useTranslations } from "use-intl";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { PendingLink } from "@/components/common/page/pending-link";

import type { PendingBuddyRequestsLinkProps } from "../buddies.types";

/**
 * Home's pending row for buddy requests (E05-T03): "2 buddy requests", to
 * the Buddies page where the request cards are. Nothing at 0. There is no
 * count badge on the navigation (docs/ui-mockups.md), so this is where
 * pending requests show; session invitations have a row of their own
 * (E07-T07).
 */
export function PendingBuddyRequestsLink({
  count,
}: PendingBuddyRequestsLinkProps) {
  const translate = useTranslations("home");
  const locale = useLocale();
  if (count === 0) return null;

  return (
    <PendingLink
      href={getAppPath(locale, "buddies")}
      label={translate("buddyRequests", { count })}
    />
  );
}
