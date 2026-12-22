import { getAppPath } from "@/components/common/app-shell/nav-items";
import type { Locale } from "@/lib/i18n/i18n.types";

import type { SessionStatus, SessionsTab } from "./sessions.types";

/** A session's page, `/{locale}/sessions/{id}`. */
export function getSessionPath(locale: Locale, sessionId: string): string {
  return `${getAppPath(locale, "sessions")}/${sessionId}`;
}

/**
 * What a participant did in a session (E09-T02),
 * `/{locale}/progress/session/{id}`: the reader, or `participantId`
 * (`?participant=`).
 */
export function getSessionSummaryPath(
  locale: Locale,
  sessionId: string,
  participantId?: string,
): string {
  const path = `${getAppPath(locale, "progress")}/session/${sessionId}`;
  return participantId === undefined
    ? path
    : `${path}?${new URLSearchParams({ participant: participantId })}`;
}

/**
 * Where a listed session opens: the reader's summary once it is completed,
 * else its page.
 */
export function getListedSessionPath(
  locale: Locale,
  { id, status }: { id: string; status: SessionStatus },
): string {
  return status === "completed"
    ? getSessionSummaryPath(locale, id)
    : getSessionPath(locale, id);
}

/**
 * The new session form, `/{locale}/sessions/new`, with `buddyId` chosen
 * at the start ("Start session with…" on the buddy list).
 */
export function getNewSessionPath(locale: Locale, buddyId?: string): string {
  const path = `${getAppPath(locale, "sessions")}/new`;
  return buddyId === undefined
    ? path
    : `${path}?${new URLSearchParams({ buddy: buddyId })}`;
}

/**
 * The Sessions page on `tab`: `/{locale}/sessions`, `?tab=invitations` or
 * `?tab=history` (Upcoming is the page without a tab, the nav item's link).
 */
export function getSessionsPath(locale: Locale, tab: SessionsTab): string {
  const path = getAppPath(locale, "sessions");
  return tab === "upcoming" ? path : `${path}?${new URLSearchParams({ tab })}`;
}
