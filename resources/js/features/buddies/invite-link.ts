import { getAppPath } from "@/components/common/app-shell/nav-items";
import { getSiteUrl } from "@/lib/seo/site-url";

import type { BuddyInviteLinkInput } from "./buddies.types";

/**
 * The absolute buddy invite link (E05-T05) for the share section and its QR
 * code: `https://gymtracker.app/lt/buddies/add/BH_3QjV5ihkxm2r5`. The origin
 * is `NEXT_PUBLIC_SITE_URL` when set (the canonical address, as in the page
 * metadata), else the page's own origin, so the link also works on local,
 * preview and LAN addresses. The link keeps the sharer's language; the
 * person opening it can switch.
 *
 * Browser only (reads `window.location` without the variable).
 */
export function getBuddyInviteUrl({
  locale,
  inviteCode,
}: BuddyInviteLinkInput): string {
  const origin = getSiteUrl() ?? window.location.origin;
  return new URL(`${getAppPath(locale, "buddies")}/add/${inviteCode}`, origin)
    .href;
}
