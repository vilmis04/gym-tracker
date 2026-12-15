import { Link } from "@inertiajs/react";
import { Link2Off, QrCode } from "lucide-react";
import { useLocale, useTranslations } from "use-intl";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { PageHeader } from "@/components/common/page/page-header";
import { Button } from "@/components/ui/button";
import { BuddyInviteCard } from "@/features/buddies/components/buddy-invite-card";
import { InviteMessage } from "@/features/buddies/components/invite-message";

import type { BuddyInvitePageProps } from "./pages.types";

/**
 * A buddy invite link, `/{locale}/buddies/add/{code}` (E05-T05), opened from
 * the QR code or a shared link. Signed-out visitors are sent to sign-in
 * first and come back here afterwards. It shows the inviter with **Send
 * request** (or the state of your relation), "This is your link" for your
 * own code, or "Link no longer valid" for an unknown or regenerated one.
 * Sending reloads the page's props, so the card shows the new relation.
 */
export default function BuddyInvitePage({ invite }: BuddyInvitePageProps) {
  const locale = useLocale();
  const translate = useTranslations("buddies");
  const buddiesPath = getAppPath(locale, "buddies");
  const goToBuddiesButton = (
    <Button variant="secondary" asChild>
      <Link href={buddiesPath}>{translate("goToBuddies")}</Link>
    </Button>
  );

  const renderContent = () => {
    switch (invite.status) {
      case "found":
        return <BuddyInviteCard inviter={invite.inviter} />;
      case "own":
        return (
          <InviteMessage
            icon={<QrCode {...MESSAGE_ICON_PROPS} />}
            title={translate("inviteOwnTitle")}
            description={translate("inviteOwnDescription")}
            action={goToBuddiesButton}
          />
        );
      case "invalid":
        return (
          <InviteMessage
            icon={<Link2Off {...MESSAGE_ICON_PROPS} />}
            title={translate("inviteInvalidTitle")}
            description={translate("inviteInvalidDescription")}
            action={goToBuddiesButton}
          />
        );
    }
  };

  return (
    <>
      <PageHeader title={translate("invitePageTitle")} backHref={buddiesPath} />
      <div className="flex flex-col items-center pt-4">{renderContent()}</div>
    </>
  );
}

const MESSAGE_ICON_PROPS = {
  "aria-hidden": true,
  size: 20,
  strokeWidth: 1.5,
} as const;
