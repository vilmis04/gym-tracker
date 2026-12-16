import { getAppPath } from "@/components/common/app-shell/nav-items";

import type { BuddyInviteLinkInput } from "./buddies.types";

/**
 * The absolute buddy invite link (E05-T05) for the share section and its QR
 * code: `https://gymtracker.app/lt/buddies/add/BH_3QjV5ihkxm2r5`, on the
 * page's own origin, so the link also works on local and LAN addresses. The
 * link keeps the sharer's language; the person opening it can switch.
 *
 * Browser only (reads `window.location`).
 */
export function getBuddyInviteUrl({
  locale,
  inviteCode,
}: BuddyInviteLinkInput): string {
  return new URL(
    `${getAppPath(locale, "buddies")}/add/${inviteCode}`,
    window.location.origin,
  ).href;
}
