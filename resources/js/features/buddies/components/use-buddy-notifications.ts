import { router, usePage } from "@inertiajs/react";
import { useEffect, useEffectEvent, useState } from "react";
import { useLocale, useTranslations } from "use-intl";

import { getAppPath } from "@/components/common/app-shell/nav-items";
import { showToast } from "@/components/ui/toast";
import { reloadInBackground } from "@/lib/inertia/reload-in-background";
import { subscribeToEcho } from "@/lib/realtime/echo";
import { createThrottle } from "@/lib/utils/create-throttle";

import { getBuddyNotification } from "../buddy-notifications";

import type { BuddyNotification } from "../buddies.types";
import type Echo from "laravel-echo";

/** At most one page reload per second for bursts of changes. */
export const REFRESH_THROTTLE_MS = 1000;

/** The broadcast of a changed connection (events/buddies.go). */
export const BUDDY_CONNECTION_CHANGED_EVENT = "BuddyConnectionChanged";

/** The broadcast that a buddy's account is gone (events/buddies.go). */
export const BUDDY_ACCOUNT_DELETED_EVENT = "BuddyAccountDeleted";

/**
 * Keeps the signed-in user's buddy data live. Everything that shows buddy
 * connections (Buddies page, Home's pending row, the invite page) comes
 * from page props, so a change only needs a reload:
 *
 * - on every `BuddyConnectionChanged` and `BuddyAccountDeleted` on the
 *   user's private channel;
 * - when the tab comes back (`focus`, `visibilitychange`), e.g. a phone
 *   waking up: broadcasts made meanwhile are not replayed;
 * - when the connection to Reverb is back after it was lost.
 *
 * Reloads are throttled ({@link REFRESH_THROTTLE_MS}). A new request to
 * the user and an accepted request of theirs also show a toast, once per
 * event (`BuddyNotification.key`; the toast id replaces rather than stacks
 * as a second guard). The user's own actions show none here: their buttons
 * confirm them already.
 *
 * Returns how many reloads it made (`useBuddyConnectionsVersion()`).
 */
export function useBuddyNotifications(): number {
  const { auth, broadcasting } = usePage().props;
  const userId = auth.user?.id;
  const locale = useLocale();
  const translate = useTranslations("buddies");
  const [version, setVersion] = useState(0);

  const refreshData = useEffectEvent(() => {
    reloadInBackground();
    setVersion((current) => current + 1);
  });

  const notify = useEffectEvent(
    ({ type, otherUserName, key }: BuddyNotification) => {
      const id = `buddy-notification:${key}`;
      if (type === "request_accepted") {
        showToast(translate("becameBuddies", { name: otherUserName }), { id });
        return;
      }
      showToast(translate("requestReceivedToast", { name: otherUserName }), {
        id,
        action: {
          label: translate("viewRequests"),
          onClick: () => router.visit(getAppPath(locale, "buddies")),
        },
      });
    },
  );

  useEffect(() => {
    if (!userId) return;

    const refreshThrottle = createThrottle(refreshData, REFRESH_THROTTLE_MS);
    const shownNotificationKeys = new Set<string>();
    const refreshOnReturn = () => {
      if (document.visibilityState === "visible") refreshThrottle.request();
    };
    window.addEventListener("focus", refreshOnReturn);
    document.addEventListener("visibilitychange", refreshOnReturn);
    const stopListening = subscribeToEcho(broadcasting, (echo) =>
      listenToBuddyConnections(echo, userId, {
        onChange: (payload) => {
          refreshThrottle.request();
          const notification = getBuddyNotification(payload, userId);
          if (!notification || shownNotificationKeys.has(notification.key))
            return;
          shownNotificationKeys.add(notification.key);
          notify(notification);
        },
        onReconnected: () => refreshThrottle.request(),
      }),
    );

    return () => {
      stopListening();
      refreshThrottle.cancel();
      window.removeEventListener("focus", refreshOnReturn);
      document.removeEventListener("visibilitychange", refreshOnReturn);
    };
  }, [broadcasting, userId]);

  return version;
}

const listenToBuddyConnections = (
  echo: Echo<"reverb">,
  userId: string,
  {
    onChange,
    onReconnected,
  }: { onChange: (payload: unknown) => void; onReconnected: () => void },
): (() => void) => {
  const channelName = `users.${userId}`;
  echo
    .private(channelName)
    .listen(BUDDY_CONNECTION_CHANGED_EVENT, onChange)
    .listen(BUDDY_ACCOUNT_DELETED_EVENT, onChange);

  // Changes made while the connection was down are missed: reload once it
  // is back.
  const connection = echo.connector.pusher.connection;
  let hasConnected = connection.state === "connected";
  const handleStateChange = ({ current }: { current: string }) => {
    if (current !== "connected") return;
    if (hasConnected) onReconnected();
    hasConnected = true;
  };
  connection.bind("state_change", handleStateChange);

  return () => {
    connection.unbind("state_change", handleStateChange);
    echo.leave(channelName);
  };
};
