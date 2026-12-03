"use client";

import { createContext, use } from "react";

/**
 * Counts the refreshes `BuddyNotifications` made for changed buddy
 * connections (E05-T06): client state that the server render doesn't
 * update, like an open Add-buddy search, reloads when it changes. 0 outside
 * `BuddyNotifications`.
 */
export const BuddyConnectionsVersionContext = createContext(0);

export function useBuddyConnectionsVersion(): number {
  return use(BuddyConnectionsVersionContext);
}
