import { getAppPath } from "@/components/common/app-shell/nav-items";
import type { Locale } from "@/lib/i18n/i18n.types";

/** A session's page, `/{locale}/sessions/{id}`. */
export function getSessionPath(locale: Locale, sessionId: string): string {
  return `${getAppPath(locale, "sessions")}/${sessionId}`;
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
