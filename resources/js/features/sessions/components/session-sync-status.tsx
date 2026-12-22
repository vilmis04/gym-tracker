import { WifiOff } from "lucide-react";
import { useMemo } from "react";
import { useTranslations } from "use-intl";

import { useCurrentUser } from "@/components/common/auth/account-context";
import { AvatarStack } from "@/components/ui/avatar-stack";

import type { SessionSyncStatusProps } from "../sessions.types";

/**
 * What the session page shows of its live sync (E08-T07): the other
 * members who have the session open now ("Here now" with their avatars)
 * and, only while this device is offline, "Offline – changes will sync"
 * (a polite live region, so it is announced as it comes and goes) instead
 * of them.
 */
export function SessionSyncStatus({
  participants,
  viewerIds,
  isOffline,
}: SessionSyncStatusProps) {
  const translate = useTranslations("sessions");
  const currentUserId = useCurrentUser()?.id;
  const otherViewers = useMemo(() => {
    // Offline, who is there can't be known.
    if (isOffline) return [];
    return participants
      .filter(
        ({ user, inviteStatus }) =>
          inviteStatus === "accepted" &&
          user.id !== currentUserId &&
          viewerIds.has(user.id),
      )
      .map(({ user }) => ({
        id: user.id,
        name: user.displayName,
        imageUrl: user.avatarUrl,
      }));
  }, [isOffline, participants, viewerIds, currentUserId]);

  return (
    <>
      {/* Always in the page, so screen readers hear it come and go; out of
          the flow (sr-only), so it leaves no gap. */}
      <p role="status" className="sr-only">
        {isOffline ? translate("offline") : ""}
      </p>
      {(isOffline || otherViewers.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {isOffline && (
            <span
              aria-hidden="true"
              className="flex items-center gap-2 rounded-full bg-surface px-3 py-1.5 text-sm font-medium"
            >
              <WifiOff size={16} strokeWidth={1.75} />
              {translate("offline")}
            </span>
          )}
          {otherViewers.length > 0 && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <AvatarStack people={otherViewers} label={translate("viewing")} />
              <span aria-hidden="true">{translate("viewing")}</span>
            </div>
          )}
        </div>
      )}
    </>
  );
}
