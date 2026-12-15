"use client";

import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useState } from "react";

import { useAccount } from "@/components/common/auth/account-context";
import { useSupabaseBrowserClient } from "@/components/common/auth/use-supabase-browser-client";
import { showToast } from "@/components/ui/toast";
import { useRouter } from "@/lib/i18n/navigation";
import { createThrottle } from "@/lib/utils/create-throttle";

import { getBuddyNotification } from "../buddy-notifications";
import { readUserDisplayName } from "../read-user-display-name";
import { subscribeToBuddyConnections } from "../subscribe-to-buddy-connections";

import type { BuddyNotification } from "../buddies.types";

/** At most one page refresh per second for bursts of changes. */
export const REFRESH_THROTTLE_MS = 1000;

/**
 * Keeps the signed-in user's buddy data live (E05-T06). Everything that
 * shows buddy connections (Buddies page, Home's pending row, the invite
 * page) is server-rendered, so a change only needs `router.refresh()`:
 *
 * - on every realtime change of the user's `buddy_connections` rows;
 * - when the tab comes back (`focus`, `visibilitychange`), e.g. a phone
 *   waking up: Realtime doesn't replay what happened meanwhile;
 * - when the channel has joined again after losing its connection.
 *
 * Refreshes are throttled ({@link REFRESH_THROTTLE_MS}). A new request to
 * the user and an accepted request of theirs also show a toast, once per
 * event (`BuddyNotification.key`; the toast id replaces rather than stacks
 * as a second guard). The user's own actions show none here: their buttons
 * confirm them already.
 *
 * Returns how many refreshes it made (`useBuddyConnectionsVersion()`).
 */
export function useBuddyNotifications(): number {
  const userId = useAccount()?.user.id;
  const supabase = useSupabaseBrowserClient();
  const router = useRouter();
  const translate = useTranslations("buddies");
  const [version, setVersion] = useState(0);

  const refreshData = useEffectEvent(() => {
    router.refresh();
    setVersion((current) => current + 1);
  });

  const notify = useEffectEvent(
    async ({ type, otherUserId, key }: BuddyNotification) => {
      const name = await readUserDisplayName(supabase, otherUserId);
      const id = `buddy-notification:${key}`;
      if (type === "request_accepted") {
        showToast(
          name === null
            ? translate("requestAcceptedToastWithoutName")
            : translate("becameBuddies", { name }),
          { id },
        );
        return;
      }
      showToast(
        name === null
          ? translate("requestReceivedToastWithoutName")
          : translate("requestReceivedToast", { name }),
        {
          id,
          action: {
            label: translate("viewRequests"),
            onClick: () => router.push("/buddies"),
          },
        },
      );
    },
  );

  useEffect(() => {
    if (!userId) return;

    const refreshThrottle = createThrottle(refreshData, REFRESH_THROTTLE_MS);
    const shownNotificationKeys = new Set<string>();
    let hasSubscribed = false;

    const unsubscribe = subscribeToBuddyConnections(supabase, {
      userId,
      onChange: (payload) => {
        refreshThrottle.request();
        const notification = getBuddyNotification(payload, userId);
        if (!notification || shownNotificationKeys.has(notification.key))
          return;
        shownNotificationKeys.add(notification.key);
        void notify(notification);
      },
      onSubscribed: () => {
        // The page was just rendered for the first join; a later join
        // follows a lost connection, so changes may have been missed.
        if (hasSubscribed) refreshThrottle.request();
        hasSubscribed = true;
      },
    });

    const refreshOnReturn = () => {
      if (document.visibilityState !== "visible") return;
      // A token that expired while the phone slept is replaced now rather
      // than at the next heartbeat.
      void supabase.realtime.setAuth();
      refreshThrottle.request();
    };
    window.addEventListener("focus", refreshOnReturn);
    document.addEventListener("visibilitychange", refreshOnReturn);

    return () => {
      unsubscribe();
      refreshThrottle.cancel();
      window.removeEventListener("focus", refreshOnReturn);
      document.removeEventListener("visibilitychange", refreshOnReturn);
    };
  }, [supabase, userId]);

  return version;
}
