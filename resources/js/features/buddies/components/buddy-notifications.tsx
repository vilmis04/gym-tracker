"use client";

import { BuddyConnectionsVersionContext } from "./buddy-connections-version";
import { useBuddyNotifications } from "./use-buddy-notifications";

import type { BuddyNotificationsProps } from "../buddies.types";

/**
 * Live buddy updates for the signed-in area (E05-T06), mounted once in the
 * `(app)` layout: refreshes the page and shows toasts for buddy events (see
 * `useBuddyNotifications()`), and tells client state that reloads itself
 * (`useBuddyConnectionsVersion()`) when it refreshed.
 */
export function BuddyNotifications({ children }: BuddyNotificationsProps) {
  const version = useBuddyNotifications();
  return (
    <BuddyConnectionsVersionContext value={version}>
      {children}
    </BuddyConnectionsVersionContext>
  );
}
