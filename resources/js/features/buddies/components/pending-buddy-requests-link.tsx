import { Link } from "@inertiajs/react";
import { ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "use-intl";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { FOCUS_RING_CLASS_NAME } from "@/components/ui/focus-ring";
import { cn } from "@/lib/utils/cn";

import type { PendingBuddyRequestsLinkProps } from "../buddies.types";

/**
 * Home's pending row for buddy requests (E05-T03), as the Home mock-up's
 * "2 session invitations" row: a 52 px bordered link with a small
 * `destructive` dot, the count and a chevron, to the Buddies page where the
 * request cards are. Nothing at 0. There is no count badge on the
 * navigation (docs/ui-mockups.md), so this is where pending requests show.
 * Session invitations (E07) get a row of their own next to it.
 */
export function PendingBuddyRequestsLink({
  count,
}: PendingBuddyRequestsLinkProps) {
  const translate = useTranslations("home");
  const locale = useLocale();
  if (count === 0) return null;

  return (
    <Link
      href={getAppPath(locale, "buddies")}
      className={cn(
        "flex min-h-13 items-center gap-3 rounded-lg border border-border px-4 text-foreground",
        FOCUS_RING_CLASS_NAME,
      )}
    >
      <span aria-hidden="true" className="size-2 rounded-full bg-destructive" />
      <span className="flex-1">{translate("buddyRequests", { count })}</span>
      <ChevronRight
        aria-hidden="true"
        size={18}
        strokeWidth={1.5}
        className="text-muted-foreground"
      />
    </Link>
  );
}
