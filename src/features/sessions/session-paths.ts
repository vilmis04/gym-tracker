import { getAppPath } from "@/components/common/app-shell/nav-items";
import type { Locale } from "@/lib/i18n/i18n.types";

import { DEFAULT_SESSION_LIST_TAB } from "./session-list-tabs";

import type { SessionListTab } from "./sessions.types";

/**
 * The New session form (E07-T02), `/{locale}/sessions/new`; with
 * `buddyId` that buddy's chip is selected ("Start session with…" on a
 * buddy row).
 */
export function getNewSessionPath(locale: Locale, buddyId?: string): string {
  const path = `${getAppPath(locale, "sessions")}/new`;
  if (buddyId === undefined) return path;
  return `${path}?${new URLSearchParams({ buddy: buddyId }).toString()}`;
}

/** A session's page, `/{locale}/sessions/{sessionId}` (E07-T02, E07-T05). */
export function getSessionPath(locale: Locale, sessionId: string): string {
  return `${getAppPath(locale, "sessions")}/${sessionId}`;
}

/**
 * The Sessions page (E07-T03) with `tab` open: `/{locale}/sessions`, or
 * `/{locale}/sessions?tab=invitations` (Upcoming, the default, has no query).
 */
export function getSessionsPath(locale: Locale, tab?: SessionListTab): string {
  const path = getAppPath(locale, "sessions");
  if (tab === undefined || tab === DEFAULT_SESSION_LIST_TAB) return path;
  return `${path}?${new URLSearchParams({ tab }).toString()}`;
}
