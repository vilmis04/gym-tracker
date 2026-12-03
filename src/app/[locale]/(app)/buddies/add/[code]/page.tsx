import { Link2Off, QrCode } from "lucide-react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { PageHeader } from "@/components/common/page/page-header";
import { Button } from "@/components/ui/button";
import { BuddyInviteCard } from "@/features/buddies/components/buddy-invite-card";
import { InviteMessage } from "@/features/buddies/components/invite-message";
import { getBuddyInvite } from "@/features/buddies/queries";

import type { Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslations("buddies");
  return { title: translate("invitePageTitle") };
}

/**
 * A buddy invite link, `/{locale}/buddies/add/{code}` (E05-T05), opened from
 * the QR code or a shared link. Signed-out visitors never get here: the
 * proxy sends them to sign-in with this URL as `redirect_url`, and Clerk
 * brings them back afterwards (E04-T01). Then it shows the inviter with
 * **Send request** (or the state of your relation), "This is your link" for
 * your own code, or "Link no longer valid" for an unknown or regenerated
 * one. Sending re-renders the page (`refresh()`), so the card shows the new
 * relation.
 */
export default async function BuddyInvitePage({
  params,
}: PageProps<"/[locale]/buddies/add/[code]">) {
  const { code } = await params;
  const [locale, translate, invite] = await Promise.all([
    getLocale(),
    getTranslations("buddies"),
    getBuddyInvite(code),
  ]);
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
